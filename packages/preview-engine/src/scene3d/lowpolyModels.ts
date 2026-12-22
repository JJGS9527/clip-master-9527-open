/**
 * 3D合成的内置低多边形模型（builtin:lowpoly-<id>）：程序生成的一套场景小件（麦田、土路、粪坑、茅房、栅栏、麦丛、树、房子…），
 * 配合「卡通渲染」（渲染3D 的风格 = 卡通）就是三渲二的动画场景。
 *
 * 每个模型一整块网格（一个模型节点就是一个物体），各部分的颜色烘在顶点色里（线性颜色），地面带一张手绘纹理（草、土粒）。
 * 单位米，原点在底部中心（放在 y = 0 的地上），正面朝 +Z。
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { MaterialInfo, ModelAsset, ModelPart } from './models'

export const LOWPOLY_PREFIX = 'builtin:lowpoly-'

type Piece = THREE.BufferGeometry
type Spec = { id: string; cn: string; note: string; build: (rnd: () => number) => { pieces: Piece[]; map?: () => THREE.Texture } }

// ── 小工具 ──

/** #rrggbb（sRGB）→ 线性颜色（顶点色按线性算；程序里色彩管理是关着的，自己换） */
function lin(hex: string): THREE.Color {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  const n = m ? parseInt(m[1] as string, 16) : 0xffffff
  const f = (v: number): number => {
    const c = v / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return new THREE.Color(f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255))
}

/** 一块几何：去索引、去掉 uv（地面除外）、刷上颜色 */
function paint(g: THREE.BufferGeometry, hex: string, keepUv = false): Piece {
  const out = g.index ? g.toNonIndexed() : g
  if (!keepUv) out.deleteAttribute('uv')
  out.deleteAttribute('uv1')
  if (!out.getAttribute('normal')) out.computeVertexNormals()
  const c = lin(hex)
  const n = out.getAttribute('position').count
  const col = new Float32Array(n * 3)
  for (let i = 0; i < n; i += 1) {
    col[i * 3] = c.r
    col[i * 3 + 1] = c.g
    col[i * 3 + 2] = c.b
  }
  out.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return out
}

function at(g: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0): THREE.BufferGeometry {
  if (rx) g.rotateX(rx)
  if (rz) g.rotateZ(rz)
  if (ry) g.rotateY(ry)
  g.translate(x, y, z)
  return g
}

const box = (w: number, h: number, d: number): THREE.BufferGeometry => new THREE.BoxGeometry(w, h, d)
const cyl = (r0: number, r1: number, h: number, seg = 7): THREE.BufferGeometry => new THREE.CylinderGeometry(r0, r1, h, seg, 1)
const ico = (r: number, detail = 0): THREE.BufferGeometry => new THREE.IcosahedronGeometry(r, detail)

type XYZ = [number, number, number]

/** 让树枝、叶片、梯档与支撑物共用端点，避免改角度后两头悬空。 */
function stem(a: XYZ, b: XYZ, r: number, color: string, tip = r, seg = 6): Piece {
  const from = new THREE.Vector3(...a)
  const to = new THREE.Vector3(...b)
  const axis = to.clone().sub(from)
  const g = cyl(tip, r, axis.length(), seg)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize()))
  const p = from.lerp(to, 0.5)
  return paint(g.translate(p.x, p.y, p.z), color)
}

function pebble(pos: XYZ, size: XYZ, color: string, angle = 0, detail = 1): Piece {
  return paint(at(ico(1, detail).scale(...size), ...pos, angle), color)
}

function ripple(x: number, y: number, z: number, r: number, color: string, arc = 2, yaw = 0): Piece {
  const g = new THREE.TorusGeometry(r, Math.min(0.024, r * 0.065), 5, 20, arc)
  return paint(at(g.scale(1, 0.72, 0.55), x, y, z, yaw, Math.PI / 2), color)
}

function mulberry(seed: number): () => number {
  let t = seed >>> 0
  return () => {
    t = (t + 0x6d2b79f5) >>> 0
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

/** 手绘纹理（地面）：一张方的画布 */
function canvasTexture(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void): () => THREE.Texture {
  return () => {
    if (typeof document === 'undefined') return new THREE.Texture()
    const cv = document.createElement('canvas')
    cv.width = size
    cv.height = size
    const g = cv.getContext('2d')
    if (g) {
      g.lineCap = 'round'
      g.lineJoin = 'round'
      draw(g, size)
    }
    const t = new THREE.CanvasTexture(cv)
    t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = THREE.RepeatWrapping
    t.wrapT = THREE.RepeatWrapping
    t.anisotropy = 8
    return t
  }
}

/** 草地上一个个「w」形的笔触 */
function grassStrokes(base: string, ink: string, density: number, seed: number): () => THREE.Texture {
  return canvasTexture(1024, (g, s) => {
    const rnd = mulberry(seed)
    g.fillStyle = base
    g.fillRect(0, 0, s, s)
    // 大色块跨边重复，避免远景变成满屏细噪点。
    for (let i = 0; i < 42; i++) {
      const x = rnd() * s, y = rnd() * s, r = 27 + rnd() * 100
      g.fillStyle = rnd() < 0.5 ? '#fff7cd20' : '#5037160d'
      for (const u of [x, x > s / 2 ? x - s : x + s]) {
        for (const v of [y, y > s / 2 ? y - s : y + s]) {
          g.beginPath()
          g.ellipse(u, v, r, 0.39 * r, -0.28, 0, 2 * Math.PI)
          g.fill()
        }
      }
    }
    g.strokeStyle = ink
    for (let i = 0; i < density; i += 1) {
      const x = rnd() * s
      const y = rnd() * s
      const w = 10 + rnd() * 12
      g.lineWidth = 3 + rnd() * 1.5
      g.beginPath()
      g.moveTo(x - w, y - w * 0.6)
      g.lineTo(x - w * 0.4, y)
      g.lineTo(x, y - w * 0.7)
      g.lineTo(x + w * 0.4, y)
      g.lineTo(x + w, y - w * 0.6)
      g.stroke()
    }
  })
}

/** 一条平放的带状路（xz 平面上的折线，宽 w），有一点厚度（描边看得见路边） */
function ribbon(pts: Array<[number, number]>, w: number, thick: number): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)))
  const n = 60
  const left: THREE.Vector2[] = []
  const right: THREE.Vector2[] = []
  for (let i = 0; i <= n; i += 1) {
    const p = curve.getPoint(i / n)
    const tg = curve.getTangent(i / n)
    const nx = -tg.z
    const nz = tg.x
    const len = Math.hypot(nx, nz) || 1
    left.push(new THREE.Vector2(p.x + (nx / len) * (w / 2), p.z + (nz / len) * (w / 2)))
    right.push(new THREE.Vector2(p.x - (nx / len) * (w / 2), p.z - (nz / len) * (w / 2)))
  }
  const shape = new THREE.Shape([...left, ...right.reverse()])
  const g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false, steps: 1 })
  // 形状在 xy 平面（y = z），挤出沿 +z：转平放到地上，厚度朝上
  g.rotateX(Math.PI / 2)
  g.translate(0, thick + 0.005, 0)
  return g
}

// ── 分子（球棍模型）──

/** 原子颜色（CPK 配色，调得柔一点配卡通）、半径（米） */
const ATOMS: Record<string, { color: string; r: number }> = {
  H: { color: '#f4f1ea', r: 0.17 },
  C: { color: '#4a4a4f', r: 0.27 },
  N: { color: '#3a6fd8', r: 0.27 },
  O: { color: '#e8473a', r: 0.27 },
  S: { color: '#f2c23a', r: 0.32 },
  Cl: { color: '#5bb85c', r: 0.31 }
}

type Molecule = { id: string; cn: string; formula: string; atoms: Array<[string, number, number, number]>; bonds: Array<[number, number, number]> }

const tet = 0.62 / Math.sqrt(3)
const MOLECULES: Molecule[] = [
  { id: 'h2o', cn: '水', formula: 'H₂O', atoms: [['O', 0, 0, 0], ['H', -0.47, -0.36, 0], ['H', 0.47, -0.36, 0]], bonds: [[0, 1, 1], [0, 2, 1]] },
  { id: 'h2s', cn: '硫化氢', formula: 'H₂S', atoms: [['S', 0, 0.08, 0], ['H', -0.5, -0.44, 0], ['H', 0.52, -0.42, 0]], bonds: [[0, 1, 1], [0, 2, 1]] },
  {
    id: 'nh3',
    cn: '氨气',
    formula: 'NH₃',
    atoms: [['N', 0, 0.12, 0], ['H', 0.58, -0.12, 0], ['H', -0.29, -0.12, 0.5], ['H', -0.29, -0.12, -0.5]],
    bonds: [[0, 1, 1], [0, 2, 1], [0, 3, 1]]
  },
  {
    id: 'ch4',
    cn: '甲烷',
    formula: 'CH₄',
    atoms: [['C', 0, 0, 0], ['H', tet, tet, tet], ['H', -tet, -tet, tet], ['H', -tet, tet, -tet], ['H', tet, -tet, -tet]],
    bonds: [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1]]
  },
  { id: 'co2', cn: '二氧化碳', formula: 'CO₂', atoms: [['C', 0, 0, 0], ['O', -0.68, 0, 0], ['O', 0.68, 0, 0]], bonds: [[0, 1, 2], [0, 2, 2]] },
  { id: 'co', cn: '一氧化碳', formula: 'CO', atoms: [['C', -0.34, 0, 0], ['O', 0.34, 0, 0]], bonds: [[0, 1, 3]] },
  { id: 'o2', cn: '氧气', formula: 'O₂', atoms: [['O', -0.34, 0, 0], ['O', 0.34, 0, 0]], bonds: [[0, 1, 2]] }
]

/** 一种分子的几何：原子是低多边形的球，键是灰色细棍（双键 / 三键并排几根） */
function moleculePieces(m: Molecule): Piece[] {
  const pieces: Piece[] = []
  const pos = m.atoms.map(([, x, y, z]) => new THREE.Vector3(x, y, z))
  const up = new THREE.Vector3(0, 1, 0)
  for (const [i, j, order] of m.bonds) {
    const a = pos[i] as THREE.Vector3
    const b = pos[j] as THREE.Vector3
    const dir = new THREE.Vector3().subVectors(b, a)
    const len = dir.length()
    dir.normalize()
    // 并排的几根键往垂直方向错开
    const side = Math.abs(dir.z) < 0.9 ? new THREE.Vector3(0, 0, 1).cross(dir).normalize() : new THREE.Vector3(1, 0, 0)
    const q = new THREE.Quaternion().setFromUnitVectors(up, dir)
    for (let k = 0; k < order; k += 1) {
      const off = (k - (order - 1) / 2) * 0.12
      const radius = order === 1 ? 0.052 : 0.035
      const g = cyl(radius, radius, len, 10)
      g.applyQuaternion(q)
      const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5).addScaledVector(side, off)
      g.translate(mid.x, mid.y, mid.z)
      pieces.push(paint(g, '#b2b6bd'))
    }
  }
  m.atoms.forEach(([el], i) => {
    const def = ATOMS[el] ?? { color: '#cccccc', r: 0.25 }
    const p = pos[i] as THREE.Vector3
    pieces.push(paint(at(ico(def.r, 2), p.x, p.y, p.z), def.color))
    // 直接在原子表面做明度分区，小尺寸时保留圆度，不另加容易误认成氢的白球。
    const atom = pieces[pieces.length - 1] as Piece
    const col = atom.getAttribute('color')
    const normal = atom.getAttribute('normal')
    for (let k = 0; k < col.count; k++) {
      const d = normal.getY(k) * 0.75 - normal.getX(k) * 0.45 + normal.getZ(k) * 0.47
      const v = d > 0.9 ? 1.18 : d < -0.25 ? 0.74 : 1
      col.setXYZ(k, col.getX(k) * v, col.getY(k) * v, col.getZ(k) * v)
    }
  })
  return pieces
}

/** 内置分子：id → 中文名、化学式（工具给标签用） */
export const LOWPOLY_MOLECULES: ReadonlyArray<{ id: string; cn: string; formula: string }> = MOLECULES.map((m) => ({ id: m.id, cn: m.cn, formula: m.formula }))

// ── 模型 ──

const SPECS: Spec[] = [
  {
    id: 'field',
    cn: '麦田地面',
    note: '60 × 60 米的金黄枯草地，手绘草纹（铺在最下面当地面）',
    build: () => {
      const g = new THREE.PlaneGeometry(60, 60, 1, 1)
      g.rotateX(-Math.PI / 2)
      // 纹理每 5 米平铺一次（uv 放大）
      const uv = g.getAttribute('uv') as THREE.BufferAttribute
      for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getX(i) * 12, uv.getY(i) * 12)
      return { pieces: [paint(g, '#ffffff', true)], map: grassStrokes('#e8bf70', '#bc8a409b', 195, 11) }
    }
  },
  {
    id: 'meadow',
    cn: '草坪地面',
    note: '60 × 60 米的绿草地，手绘草纹',
    build: () => {
      const g = new THREE.PlaneGeometry(60, 60, 1, 1)
      g.rotateX(-Math.PI / 2)
      const uv = g.getAttribute('uv') as THREE.BufferAttribute
      for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getX(i) * 12, uv.getY(i) * 12)
      return { pieces: [paint(g, '#ffffff', true)], map: grassStrokes('#a8ce72', '#5588499c', 225, 23) }
    }
  },
  {
    id: 'road',
    cn: '土路',
    note: '一条弯弯的红土路（宽 2 米、长约 16 米），带车辙和土粒',
    build: (rnd) => {
      const path: Array<[number, number]> = [
        [-2.5, 8],
        [-1.6, 4],
        [0, 1],
        [1.6, -2.5],
        [2.4, -8]
      ]
      const pieces: Piece[] = [paint(ribbon(path, 2.1, 0.03), '#d58651')]
      // 车辙：两条窄一点、颜色深一点的带子，浮起 2 毫米
      for (const off of [-0.45, 0.45]) {
        const g = ribbon(
          path.map(([x, z]) => [x + off, z] as [number, number]),
          0.16,
          0.005
        )
        g.translate(0, 0.03, 0)
        pieces.push(paint(g, '#c06c43'))
      }
      // 土粒：路上的小石子
      const curve = new THREE.CatmullRomCurve3(path.map(([x, z]) => new THREE.Vector3(x, 0, z)))
      for (let i = 0; i < 40; i += 1) {
        const p = curve.getPoint(rnd())
        const s = 0.03 + rnd() * 0.061
        pieces.push(paint(at(ico(s).scale(1.4, 0.46, 1), p.x + (rnd() - 0.5) * 1.6, 0.03, p.z + (rnd() - 0.5) * 0.6, rnd() * 3), rnd() < 0.5 ? '#9a4a22' : '#e08250'))
      }
      return { pieces }
    }
  },
  {
    id: 'tank',
    cn: '粪池 · 检修口',
    note: '四周固定的水泥池顶，中间留 1.8 米方口，可加独立盖板和护栏',
    build: () => {
      const pieces: Piece[] = []
      for (const sign of [-1, 1]) {
        pieces.push(paint(at(box(3.84, 0.16, 0.78), 0, 0.08, sign * 1.29), '#abb6b5'))
        pieces.push(paint(at(box(1.02, 0.16, 1.8), sign * 1.41, 0.08, 0), '#98a3a1'))
        pieces.push(paint(at(box(1.82, 0.025, 0.094), 0, 0.167, sign * 0.95), '#40525c'))
        pieces.push(paint(at(box(0.094, 0.025, 2), sign * 0.95, 0.167, 0), '#40525c'))
        for (let i = -3; i <= 3; i++) pieces.push(paint(at(box(0.14, 0.015, 0.25), i * 0.26, 0.172, sign * 1.26, -0.37), i % 2 ? '#f5bf38' : '#363e43'))
      }
      pieces.push(paint(at(box(1.8, 0.019, 1.8), 0, 0.038, 0), '#674735'))
      for (let i = 0; i < 5; i++) pieces.push(ripple(0.55 * Math.sin(i * 5), 0.052, 0.65 * Math.cos(i * 5), 0.19, '#be9046', 3.7))
      return { pieces }
    }
  },
  {
    id: 'hatch',
    cn: '检修盖板',
    note: '可单独旋转的金属板，带防滑棱、拉手和固定孔',
    build: () => {
      const pieces = [paint(box(1.94, 0.086, 1.94), '#518581')]
      for (let i = -4; i <= 4; i++) {
        pieces.push(paint(at(box(0.067, 0.024, 1.41), i * 0.185, 0.047, 0), '#84b7ac'))
      }
      for (const x of [-0.85, 0.85]) for (const z of [-0.85, 0.85]) {
        pieces.push(paint(at(cyl(0.059, 0.059, 0.025), x, 0.047, z), '#243843'))
      }
      for (const x of [-0.18, 0.18]) pieces.push(paint(at(box(0.06, 0.092, 0.06), x, 0.078, 0.82), '#2d454c'))
      pieces.push(paint(at(box(0.42, 0.051, 0.06), 0, 0.139, 0.82), '#2d454c'))
      return { pieces }
    }
  },
  {
    id: 'tank-section',
    cn: '粪池 · 剖面',
    note: '剖开展示液面、上方的空气层和顶部检修口',
    build: () => {
      const pieces = [paint(at(box(5, 0.21, 2), 0, 0.105, 0), '#778390'),
        paint(at(box(4.56, 2.7, 0.16), 0, 1.56, -0.91), '#253e50'),
        paint(at(box(4.56, 1.11, 1.85), 0, 0.76, 0.087), '#94633d')]
      for (const s of [-1, 1]) {
        pieces.push(paint(at(box(0.22, 2.7, 2), s * 2.39, 1.56, 0), '#a4b6bd'))
        pieces.push(paint(at(box(1.97, 0.2, 2), s * 1.515, 3, 0), '#becbd1'))
      }
      for (let i = 0; i <= 14; i++) {
        pieces.push(paint(at(ico(0.19, 1).scale(1, 0.36, 0.35), (i - 7) * 0.30, 1.30, 0.968), '#c88f42'))
      }
      return { pieces }
    }
  },
  {
    id: 'handset',
    cn: '手机',
    note: '侧握手机，搭配打电话动作使用',
    build: () => ({ pieces: [
      paint(box(0.046, 0.295, 0.157), '#253847'),
      paint(at(box(0.012, 0.249, 0.132), 0.023, 0, 0), '#71dccf'),
      paint(at(box(0.012, 0.068, 0.044), -0.024, 0.094, 0.04), '#9faabe')
    ] })
  },
  {
    id: 'pit',
    cn: '粪坑',
    note: '直径约 3 米的坑：一圈隆起的土边、里面一池粪水（漂着几块东西）',
    build: (rnd) => {
      const pieces: Piece[] = []
      const rim = new THREE.LatheGeometry(
        [
          [2.25, 0.0],
          [2.1, 0.06],
          [1.8, 0.24],
          [1.5, 0.3],
          [1.3, 0.16],
          [1.25, -0.02]
        ].map(([r, y]) => new THREE.Vector2(r, y)),
        24
      )
      pieces.push(paint(rim, '#bb673f'))
      for (let i = 0; i < 15; i++) {
        const a = (i + rnd() * 0.4) * Math.PI * 2 / 15
        const x = Math.cos(a), z = Math.sin(a)
        pieces.push(pebble([1.69 * x, 0.259, 1.69 * z], [0.09 + rnd() * 0.13, 0.048, 0.087], i % 3 === 0 ? '#905136' : '#de8a56', -a + 1.57, 0))
      }
      for (const [x, z] of [[0.5, -0.45], [-0.37, 0.42]] as [number, number][]) {
        pieces.push(ripple(x, 0.066, z, 0.34, '#c99c4d', 3.8), ripple(x, 0.066, z, 0.48, '#c99c4d', 1.3, 2))
      }
      pieces.push(paint(at(new THREE.CircleGeometry(1.3, 24), 0, 0.06, 0, 0, -Math.PI / 2), '#8b6326'))
      // 坑口一圈墨线（土边是开口的曲面，自己描不出边）
      pieces.push(paint(at(new THREE.TorusGeometry(1.29, 0.03, 4, 32), 0, 0.07, 0, 0, Math.PI / 2), '#2a211c'))
      for (let i = 0; i < 9; i += 1) {
        const a = rnd() * Math.PI * 2
        const r = Math.sqrt(rnd()) * 1.05
        pieces.push(paint(at(ico(0.06 + rnd() * 0.08), Math.cos(a) * r, 0.07, Math.sin(a) * r), rnd() < 0.5 ? '#6d4b1a' : '#a77d36'))
      }
      // 塌掉的木板盖子
      for (const [x, z, ry, rx] of [
        [-0.5, 1.1, 0.5, 0.15],
        [0.9, 0.7, -0.7, -0.1],
        [-1.4, -0.6, 1.2, 0.05]
      ] as Array<[number, number, number, number]>) {
        pieces.push(paint(at(box(1.1, 0.06, 0.22), x, 0.14, z, ry, rx), '#8a6038'))
      }
      return { pieces }
    }
  },
  {
    id: 'outhouse',
    cn: '茅房',
    note: '木板钉的小茅房（门上一个月牙孔），高约 2.9 米',
    build: () => {
      const pieces: Piece[] = []
      const W = 1.6
      const D = 1.5
      const H = 2.3
      pieces.push(paint(at(box(W, H, D), 0, H / 2, 0), '#a8743f'))
      // 竖木板的缝：前后左右几条深色的细条
      for (let i = 1; i < 5; i += 1) {
        const x = -W / 2 + (i * W) / 5
        pieces.push(paint(at(box(0.02, H * 0.98, 0.02), x, H / 2, D / 2 + 0.005), '#6d4a2c'))
        pieces.push(paint(at(box(0.02, H * 0.98, 0.02), x, H / 2, -D / 2 - 0.005), '#6d4a2c'))
      }
      // 屋顶（两块斜板）
      for (const s of [-1, 1]) {
        pieces.push(paint(at(box(W * 0.68, 0.1, D * 1.25), (s * W) / 4.3, H + 0.32, 0, 0, 0, -s * 0.48), '#6f4b2e'))
      }
      // 山墙三角
      const tri = new THREE.Shape([new THREE.Vector2(-W / 2, 0), new THREE.Vector2(W / 2, 0), new THREE.Vector2(0, 0.62)])
      for (const z of [D / 2, -D / 2 - 0.04]) pieces.push(paint(at(new THREE.ExtrudeGeometry(tri, { depth: 0.04, bevelEnabled: false }), 0, H, z), '#9a6838'))
      // 门板、弯月透气窗和五金共用铰链轴。门框后留深色暗部。
      const front = D / 2
      pieces.push(paint(at(box(0.97, 1.95, 0.05), 0, 0.975, front + 0.019), '#503525'))
      const panel = (g: Piece, x: number, y: number, z: number, color: string): void => {
        g.translate(x + 0.42, y, z).rotateY(-0.22).translate(-0.42, 0, front + 0.088)
        pieces.push(paint(g, color))
      }
      const door = new THREE.Shape()
      door.moveTo(-0.42, 0)
      door.lineTo(0.42, 0)
      door.lineTo(0.42, 1.84)
      door.lineTo(-0.42, 1.84)
      door.closePath()
      const moon = new THREE.Path()
      moon.moveTo(0.064, 1.67)
      moon.bezierCurveTo(-0.24, 1.7, -0.24, 1.29, 0.064, 1.32)
      moon.bezierCurveTo(-0.064, 1.39, -0.064, 1.6, 0.064, 1.67)
      door.holes.push(moon)
      panel(new THREE.ExtrudeGeometry(door, { depth: 0.055, bevelEnabled: false }), 0, 0.045, 0, '#c18849')
      for (const side of [-1, 1]) {
        pieces.push(paint(at(box(0.096, 2.01, 0.095), side * 0.49, 1.005, front + 0.04), '#70452c'))
        pieces.push(paint(at(box(0.13, 2.32, 0.14), side * 0.755, 1.16, front - 0.02), '#70452c'))
        panel(box(0.031, 1.79, 0.01), 0.196 * side, 0.955, 0.056, '#905531')
        panel(box(0.86, 0.087, 0.049), 0, 0.935 + side * 0.786, 0.075, '#82562d')
        panel(box(0.185, 0.068, 0.053), -0.35, 0.934 + 0.625 * side, 0.08, '#433839')
      }
      panel(ico(0.06, 1), 0.294, 0.96, 0.107, '#49332b')
      pieces.push(paint(at(box(1.1, 0.1, 0.11), 0, 1.999, front + 0.05), '#613e27'))
      pieces.push(paint(at(box(0.15, 0.14, D * 1.27), 0, 2.875, 0), '#543827'))
      pieces.push(paint(at(box(1.22, 0.09, 0.4), 0, 0.045, front + 0.28), '#906748'))
      return { pieces }
    }
  },
  {
    id: 'fence',
    cn: '木栅栏',
    note: '一段 4 米长的木栅栏（三根桩、两道横杆），可以排成一排',
    build: (rnd) => {
      const pieces: Piece[] = []
      for (let i = 0; i < 3; i += 1) {
        const x = -2 + i * 2
        pieces.push(paint(at(box(0.16, 1.25 + rnd() * 0.08, 0.16), x, 0.63, 0, (rnd() - 0.5) * 0.12), '#905d3d'))
      }
      for (const y of [0.45, 0.95]) pieces.push(paint(at(box(4.2, 0.134, 0.078), 0, y, 0.099, 0, 0, (rnd() - 0.5) * 0.04), '#b47a4e'))
      for (const x of [-2, 0, 2]) {
        pieces.push(paint(at(cyl(0.045, 0.128, 0.145, 4), x, 1.312, 0, Math.PI / 4), '#d49959'))
        for (const y of [0.45, 0.95]) pieces.push(pebble([x, y, 0.138], [0.029, 0.029, 0.016], '#574236', 0, 0))
      }
      return { pieces }
    }
  },
  {
    id: 'wheat',
    cn: '麦丛',
    note: '一丛金黄的麦子（约 1.6 × 1 米，高 1.2 米），一根根细杆顶着麦穗',
    build: (rnd) => {
      const pieces: Piece[] = []
      for (let i = 0; i < 25; i++) {
        const x = (rnd() - 0.5) * 1.6, z = (rnd() - 0.5) * 1.0
        const h = 0.8 + rnd() * 0.45, dx = (rnd() - 0.5) * 0.32
        pieces.push(stem([x, 0, z], [x + dx, h + 0.16, z], 0.02, '#ad772d', 0.011, 5))
        const side = i % 2 ? 1 : -1
        pieces.push(stem([x + dx * 0.38, h * 0.42, z], [x + side * 0.19 + dx, h * 0.83, z], 0.038, '#c89435', 0.001, 4))
        for (let j = 0; j < 3; j++) {
          const y = h + j * 0.082
          const ear = ico(1).scale(0.061 - j * 0.007, 0.104, 0.046)
          ear.rotateZ(-dx + (j === 2 ? 0 : j ? 0.31 : -0.31))
          pieces.push(paint(at(ear, x + dx * y / (h + 0.16), y, z), ['#dfa13a', '#efb946', '#ffda71'][j] as string))
        }
      }
      return { pieces }
    }
  },
  {
    id: 'tree',
    cn: '阔叶树',
    note: '一棵低多边形的树（高约 4 米），树冠是几团绿',
    build: (rnd) => {
      const pieces: Piece[] = [paint(at(cyl(0.12, 0.2, 2.2, 7), 0, 1.1, 0), '#7a5638')]
      pieces.push(paint(at(cyl(0.05, 0.08, 1.0, 5), 0.35, 2.0, 0, 0, 0, -0.7), '#7a5638'))
      for (const [x, y, z, r] of [
        [0, 3.0, 0, 1.0],
        [0.7, 2.6, 0.2, 0.7],
        [-0.6, 2.7, -0.1, 0.75],
        [0.1, 3.5, -0.2, 0.65]
      ] as Array<[number, number, number, number]>) {
        pieces.push(paint(at(ico(r * (0.95 + rnd() * 0.1), 1), x, y, z, rnd() * 3), rnd() < 0.5 ? '#6f9a45' : '#7caa4e'))
      }
      for (const s of [-1, 1]) {
        pieces.push(stem([0, 1.35, 0], [s * 0.77, 2.45, s * 0.14], 0.098, '#845b38', 0.055))
        pieces.push(stem([0, 0.34, 0], [s * 0.46, 0.025, s * 0.23], 0.135, '#755030', 0.039))
      }
      pieces.push(pebble([-0.36, 3.32, 0.49], [0.72, 0.61, 0.64], '#9cc461'))
      pieces.push(pebble([0.66, 3.14, 0.35], [0.58, 0.52, 0.57], '#8bb849'))
      return { pieces }
    }
  },
  {
    id: 'pine',
    cn: '松树',
    note: '一棵三层的低多边形松树（高约 4.5 米）',
    build: () => {
      const pieces: Piece[] = [paint(at(cyl(0.12, 0.16, 1.2, 6), 0, 0.6, 0), '#6a4a30')]
      for (const [y, r, h] of [
        [1.4, 1.2, 1.6],
        [2.4, 0.95, 1.4],
        [3.3, 0.65, 1.3]
      ] as Array<[number, number, number]>) {
        const tier = new THREE.ConeGeometry(r, h, 10, 1)
        const verts = tier.getAttribute('position')
        for (let i = 0; i < verts.count; i++) {
          const a = Math.atan2(verts.getX(i), verts.getZ(i))
          if (verts.getY(i) < 0) verts.setY(i, verts.getY(i) + Math.cos(a * 5) * 0.073)
        }
        tier.computeVertexNormals()
        pieces.push(paint(at(tier, 0, y + h / 2 - 0.3, 0, y), y < 2 ? '#38755b' : y < 3 ? '#50936a' : '#79ad63'))
      }
      return { pieces }
    }
  },
  {
    id: 'bush',
    cn: '灌木丛',
    note: '一团低矮的灌木（约 1.4 米宽）',
    build: (rnd) => {
      const pieces: Piece[] = []
      for (const [x, z, r] of [
        [0, 0, 0.5],
        [0.45, 0.1, 0.38],
        [-0.42, -0.05, 0.4],
        [0.1, -0.3, 0.33]
      ] as Array<[number, number, number]>) {
        pieces.push(paint(at(ico(r, 1), x, r * 0.75, z, rnd() * 3), rnd() < 0.5 ? '#6f9a45' : '#5f8a3d'))
      }
      for (let j = 0; j < 7; j++) {
        const x = -0.54 + j * 0.18
        pieces.push(pebble([x, 0.497 + 0.21 * Math.cos(x * 3.1), 0.192], [0.187, 0.149, 0.165], j % 2 ? '#93ba4d' : '#82b14b'))
      }
      return { pieces }
    }
  },
  {
    id: 'rock',
    cn: '石头',
    note: '一块棱角分明的石头（约 1 米）',
    build: (rnd) => {
      const g = new THREE.DodecahedronGeometry(0.5, 0)
      const pos = g.getAttribute('position') as THREE.BufferAttribute
      // 十二面体同一个角展开后有多个顶点，必须用同一位移，不能按面随机挪出裂隙。
      const phase = rnd() * 5
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
        const s = 1.04 + 0.112 * Math.sin(5 * x + 7 * z + 9 * y + phase)
        pos.setXYZ(i, x * s, Math.max(-0.28, y * 0.68 + x * 0.19), z * s)
      }
      g.computeVertexNormals()
      g.translate(0, 0.28, 0)
      return { pieces: [paint(g, '#888991'), pebble([0.39, 0.088, 0.18], [0.22, 0.117, 0.175], '#aaa391', 0.6, 0)] }
    }
  },
  {
    id: 'house',
    cn: '小房子',
    note: '一栋带尖顶的小砖房（门、两扇窗、烟囱），高约 4 米',
    build: () => {
      const pieces: Piece[] = []
      pieces.push(paint(at(box(4, 2.6, 3.2), 0, 1.3, 0), '#d9a07a'))
      const roof = new THREE.Shape([new THREE.Vector2(-2.3, 0), new THREE.Vector2(2.3, 0), new THREE.Vector2(0, 1.5)])
      pieces.push(paint(at(new THREE.ExtrudeGeometry(roof, { depth: 3.6, bevelEnabled: false }), 0, 2.6, -1.8), '#b0503a'))
      pieces.push(paint(at(box(0.45, 1.0, 0.45), 1.2, 3.4, -0.4), '#8a4a3a'))
      pieces.push(paint(at(box(0.9, 1.7, 0.06), 0, 0.85, 1.62), '#7a5232'))
      for (const x of [-1.25, 1.25]) {
        pieces.push(paint(at(box(0.8, 0.8, 0.06), x, 1.55, 1.62), '#a8d8ea'))
        pieces.push(paint(at(box(0.06, 0.8, 0.08), x, 1.55, 1.64), '#ffffff'))
      }
      // 窗台、窗棂、檐口和门阶使正面与侧面都有可读的比例。
      pieces.push(paint(at(box(4.05, 0.22, 3.25), 0, 0.11, 0), '#b87956'))
      pieces.push(paint(at(box(4.65, 0.13, 3.67), 0, 2.61, 0), '#7d4136'))
      pieces.push(paint(at(box(0.56, 0.13, 0.56), 1.2, 3.9, -0.4), '#713a32'))
      pieces.push(paint(at(box(1.27, 0.13, 0.53), 0, 0.065, 1.795), '#b19378'))
      pieces.push(pebble([0.309, 0.897, 1.678], [0.056, 0.056, 0.042], '#ffc260'))
      for (const s of [-1, 1]) {
        const x = s * 1.25
        pieces.push(paint(at(box(0.96, 0.095, 0.18), x, 1.12, 1.66), '#fff1ce'))
        pieces.push(paint(at(box(0.82, 0.068, 0.061), x, 1.55, 1.652), '#fff6e3'))
        pieces.push(paint(at(box(0.06, 0.9, 1.19), s * 2, 1.52, 0.16), '#a8d4dc'))
        pieces.push(paint(at(box(0.085, 0.91, 0.071), s * 2.01, 1.52, 0.16), '#fff1db'))
        pieces.push(paint(at(box(0.13, 0.079, 1.28), s * 2.024, 1.068, 0.16), '#fff1db'))
        pieces.push(paint(at(box(2.8, 0.09, 3.68), s * 1.15, 3.38, 0, 0, 0, -s * 0.577), '#c65b41'))
      }
      return { pieces }
    }
  },
  {
    id: 'crate',
    cn: '木箱',
    note: '一个 0.8 米的木箱（四周钉着木条）',
    build: () => {
      const pieces: Piece[] = [paint(at(box(0.8, 0.8, 0.8), 0, 0.4, 0), '#c48a4a')]
      for (const s of [-1, 1]) {
        pieces.push(paint(at(box(0.82, 0.09, 0.82), 0, 0.4 + s * 0.36, 0), '#8a5a2a'))
        pieces.push(paint(at(box(0.09, 0.82, 0.82), s * 0.36, 0.4, 0), '#8a5a2a'))
      }
      for (const s of [-1, 1]) {
        pieces.push(paint(at(box(0.98, 0.084, 0.038), 0, 0.4, s * 0.407, 0, 0, s * 0.7854), '#925a2b'))
        pieces.push(paint(at(box(0.038, 0.084, 0.98), s * 0.407, 0.4, 0, 0, s * 0.7854), '#995c2f'))
        for (const x of [-0.358, 0.358]) for (const y of [0.042, 0.758]) {
          pieces.push(pebble([x, y, s * 0.425], [0.025, 0.025, 0.012], '#514642', 0, 0))
        }
      }
      return { pieces }
    }
  },
  {
    id: 'toilet',
    cn: '马桶',
    note: '白色马桶（水箱、马桶圈、盖子），高约 0.8 米',
    build: () => {
      const pieces: Piece[] = []
      const bowl = new THREE.LatheGeometry(
        [
          [0.14, 0],
          [0.17, 0.2],
          [0.24, 0.36],
          [0.25, 0.4],
          [0.179, 0.4], [0.116, 0.287], [0, 0.26]
        ].map(([r, y]) => new THREE.Vector2(r, y)),
        14
      )
      bowl.scale(1, 1, 1.25)
      pieces.push(paint(bowl, '#f3f1ec'))
      pieces.push(paint(at(new THREE.TorusGeometry(0.2, 0.035, 8, 24).scale(1, 1.25, 1), 0, 0.42, 0, 0, Math.PI / 2), '#e8e4dc'))
      pieces.push(paint(at(box(0.46, 0.42, 0.18), 0, 0.62, -0.32), '#f3f1ec'))
      pieces.push(paint(at(box(0.5, 0.05, 0.22), 0, 0.85, -0.32), '#e8e4dc'))
      pieces.push(paint(at(box(0.08, 0.03, 0.03), -0.15, 0.78, -0.21), '#b8bfc8'))
      pieces.push(paint(at(cyl(0.151, 0.143, 0.017, 20).scale(1, 1, 1.26), 0, 0.327, 0), '#72bccc'))
      pieces.push(paint(at(box(0.28, 0.195, 0.147), 0, 0.372, -0.286), '#d6dfe2'))
      pieces.push(paint(at(cyl(0.157, 0.177, 0.049, 18).scale(1, 1, 1.23), 0, 0.0245, 0), '#e2e5e6'))
      return { pieces }
    }
  },
  {
    id: 'cloud',
    cn: '云朵',
    note: '一朵低多边形的白云（约 3 米宽，放在高处）',
    build: (rnd) => {
      const pieces: Piece[] = []
      for (const [x, y, r] of [
        [0, 0.5, 0.7],
        [0.8, 0.35, 0.55],
        [-0.8, 0.35, 0.55],
        [0.35, 0.85, 0.5]
      ] as Array<[number, number, number]>) {
        const g = ico(r, 1)
        g.scale(1, 0.8, 0.8)
        pieces.push(paint(at(g, x, y, 0, rnd() * 3), '#fffdf6'))
      }
      pieces.push(pebble([-0.1, 0.267, 0], [1.205, 0.297, 0.512], '#dce9f5'))
      pieces.push(pebble([-0.48, 0.688, 0.116], [0.479, 0.476, 0.443], '#faffff'))
      return { pieces }
    }
  },
  // ── 科普道具（十万个不小心：指示、警告、气体、细菌、分子…）──
  {
    id: 'pond',
    cn: '池塘',
    note: '一片 6 米宽的浅蓝水面（贴地），岸边一圈石头、几片荷叶',
    build: (rnd) => {
      const pieces: Piece[] = []
      const water = new THREE.CylinderGeometry(3, 3, 0.04, 28, 1)
      water.scale(1, 1, 0.78)
      pieces.push(paint(at(water, 0, 0.02, 0), '#6fb8d8'))
      const deep = new THREE.CylinderGeometry(1.7, 1.7, 0.02, 24, 1)
      deep.scale(1, 1, 0.75)
      pieces.push(paint(at(deep, 0.3, 0.05, -0.2), '#4f98c0'))
      for (let i = 0; i < 16; i += 1) {
        const a = (i / 16) * Math.PI * 2 + rnd() * 0.2
        const r = 0.16 + rnd() * 0.14
        const g = ico(r, 0)
        g.scale(1, 0.6, 1)
        pieces.push(paint(at(g, Math.cos(a) * 3.05, r * 0.3, Math.sin(a) * 3.05 * 0.78, rnd() * 3), rnd() < 0.5 ? '#9a948c' : '#b4ada4'))
      }
      for (const [x, z] of [[-1.4, 0.8], [-0.8, 1.3], [1.6, 0.9]] as Array<[number, number]>) {
        const pad = new THREE.CylinderGeometry(0.32, 0.32, 0.041, 16, 1, false, 0.3, Math.PI * 1.8)
        pieces.push(paint(at(pad, x, 0.057, z, rnd() * 6), '#6fa84a'))
      }
      for (let i = 0; i < 5; i++) {
        const x = i % 2 ? -1.4 : 1.6, z = (i - 2) * 0.59
        pieces.push(ripple(x, 0.069, z, 0.28 + rnd() * 0.36, '#c3f5ed', 1.77, i * 1.2))
      }
      // 水边两簇香蒲，穗子和叶片从同一个基点长出。
      for (const sign of [-1, 1]) for (let j = 0; j < 6; j++) {
        const x = sign * (2.49 + rnd() * 0.38), z = rnd() * 0.8 - 0.84, h = 0.52 + rnd() * 0.45
        pieces.push(stem([x, 0.025, z], [x, h, z], 0.022, '#497850', 0.014))
        pieces.push(stem([x, h - 0.194, z], [x, h + 0.034, z], 0.044, '#865339', 0.032))
        pieces.push(stem([x, 0.03, z], [x + 0.244 * sign, h * 0.8, z + 0.08], 0.075, '#81b053', 0.002, 4))
      }
      return { pieces }
    }
  },
  {
    id: 'poop',
    cn: '便便',
    note: '一坨卡通便便（三层盘起来，约 0.5 米高）',
    build: () => {
      const pieces: Piece[] = []
      for (const [y, r, t] of [
        [0.08, 0.24, 0.1],
        [0.22, 0.17, 0.085],
        [0.34, 0.1, 0.07]
      ] as Array<[number, number, number]>) {
        const g = new THREE.TorusGeometry(r, t, 6, 14)
        g.rotateX(Math.PI / 2)
        g.translate(0, y, 0)
        pieces.push(paint(g, '#8a5a2a'))
      }
      const tip = new THREE.ConeGeometry(0.07, 0.14, 7)
      pieces.push(paint(at(tip, 0.02, 0.44, 0, 0, 0, -0.3), '#8a5a2a'))
      for (const x of [-0.06, 0.06]) {
        pieces.push(paint(at(ico(0.04, 1), x, 0.26, 0.2), '#ffffff'))
        pieces.push(paint(at(ico(0.018, 0), x, 0.26, 0.235), '#2a211c'))
      }
      pieces.push(pebble([0, 0.195, 0], [0.172, 0.196, 0.171], '#905b2d'))
      pieces.push(pebble([0, 0.182, 0.247], [0.043, 0.019, 0.022], '#46251c'))
      for (const s of [-1, 1]) pieces.push(pebble([s * 0.14, 0.218, 0.216], [0.045, 0.024, 0.022], '#d37d59'))
      return { pieces }
    }
  },
  {
    id: 'arrow',
    cn: '指示箭头',
    note: '一个红色的大箭头（约 1.2 米长，尖朝下、原点在尖上）：放在要指的东西正上方',
    build: () => {
      const pieces: Piece[] = []
      const head = new THREE.ConeGeometry(0.32, 0.5, 4)
      head.rotateZ(Math.PI)
      head.rotateY(Math.PI / 4)
      pieces.push(paint(at(head, 0, 0.25, 0), '#e8573a'))
      pieces.push(paint(at(box(0.24, 0.72, 0.24), 0, 0.5 + 0.35, 0), '#e8573a'))
      pieces.push(paint(at(box(0.246, 0.08, 0.246), 0, 1.092, 0), '#ffac46'))
      pieces.push(paint(at(box(0.043, 0.39, 0.012), -0.062, 0.81, 0.122), '#ff9568'))
      return { pieces }
    }
  },
  {
    id: 'sign',
    cn: '警示牌',
    note: '一块黄色三角警示牌（插在木桩上，约 1.8 米高）',
    build: () => {
      const pieces: Piece[] = []
      pieces.push(paint(at(box(0.112, 1.2, 0.115), 0, 0.6, -0.022), '#8a6448'))
      const tri = new THREE.Shape([new THREE.Vector2(-0.48, 0), new THREE.Vector2(0.48, 0), new THREE.Vector2(0, 0.84)])
      const board = new THREE.ExtrudeGeometry(tri, { depth: 0.05, bevelEnabled: false })
      pieces.push(paint(at(board, 0, 0.95, 0.02), '#ffd23f'))
      pieces.push(paint(at(box(0.08, 0.34, 0.02), 0, 1.33, 0.08), '#2a211c'))
      pieces.push(paint(at(box(0.08, 0.08, 0.02), 0, 1.1, 0.08), '#2a211c'))
      const edge: XYZ[] = [[-0.46, 0.963, 0.069], [0.46, 0.963, 0.069], [0, 1.762, 0.069]]
      edge.forEach((a, i) => pieces.push(stem(a, edge[(i + 1) % 3] as XYZ, 0.025, '#4e3423')))
      pieces.push(paint(at(cyl(0.079, 0.123, 0.19, 8), 0, 0.095, 0), '#6c6259'))
      return { pieces }
    }
  },
  {
    id: 'bubble',
    cn: '气泡',
    note: '一个 0.35 米的气泡（毒气、沼气往上冒用；模型颜色改它的颜色）',
    build: () => {
      const pieces: Piece[] = [paint(at(ico(0.175, 2), 0, 0.175, 0), '#aada74')]
      pieces.push(paint(at(ico(0.04, 0), -0.06, 0.26, 0.13), '#ffffff'))
      pieces.push(pebble([-0.114, 0.21, 0.126], [0.017, 0.018, 0.014], '#f7ffd0'))
      pieces.push(pebble([0.067, 0.055, 0.094], [0.042, 0.023, 0.032], '#d1ee90'))
      return { pieces }
    }
  },
  {
    id: 'stink',
    cn: '臭气',
    note: '一缕弯弯曲曲往上飘的绿色臭气（约 1.4 米高）',
    build: () => {
      const pts: THREE.Vector3[] = []
      for (let i = 0; i <= 16; i += 1) {
        const u = i / 16
        pts.push(new THREE.Vector3(Math.sin(u * Math.PI * 3) * 0.14, u * 1.4, 0))
      }
      const curve = new THREE.CatmullRomCurve3(pts)
      const g = new THREE.TubeGeometry(curve, 32, 0.045, 5, false)
      const pos = g.getAttribute('position')
      for (let i = 0; i < pos.count; i++) {
        const u = Math.floor(i / 6) / 32
        const p = curve.getPointAt(u)
        const v = new THREE.Vector3().fromBufferAttribute(pos, i).lerp(p, Math.pow(u, 4))
        pos.setXYZ(i, v.x, v.y, v.z)
      }
      g.computeVertexNormals()
      return { pieces: [paint(g, '#8fc24a'), pebble([0, 0, 0], [0.045, 0.045, 0.045], '#8fc24a')] }
    }
  },
  {
    id: 'fly',
    cn: '苍蝇',
    note: '一只卡通苍蝇（约 0.25 米，翅膀半透明的浅蓝）',
    build: () => {
      const pieces: Piece[] = []
      const body = ico(0.07, 1)
      body.scale(1, 0.8, 1.3)
      pieces.push(paint(at(body, 0, 0.08, 0), '#2f2a26'))
      pieces.push(paint(at(ico(0.05, 1), 0, 0.09, 0.1), '#2f2a26'))
      for (const s of [-1, 1]) {
        pieces.push(paint(at(ico(0.026, 0), s * 0.035, 0.11, 0.135), '#c4503f'))
        const wing = ico(0.08, 1)
        wing.scale(0.5, 0.12, 1)
        pieces.push(paint(at(wing, s * 0.074, 0.141, -0.021, -s * 0.69, 0, s * 0.3), '#d8eef8'))
      }
      for (const s of [-1, 1]) {
        pieces.push(stem([s * 0.023, 0.107, 0.037], [s * 0.105, 0.154, -0.053], 0.011, '#7692a0', 0.004))
        for (const z of [-0.047, 0, 0.047]) {
          const knee: XYZ = [s * 0.084, 0.061, z * 1.4]
          pieces.push(stem([s * 0.028, 0.069, z], knee, 0.009, '#372e30'))
          pieces.push(stem(knee, [s * 0.108, 0.002, z * 1.85], 0.009, '#372e30', 0.005))
        }
      }
      return { pieces }
    }
  },
  {
    id: 'germ',
    cn: '细菌',
    note: '一个绿色的卡通细菌（约 0.6 米，一圈小触角、两只眼睛）',
    build: () => {
      const pieces: Piece[] = [paint(at(ico(0.25, 2), 0, 0.3, 0), '#7cc24a')]
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2
        const tip = new THREE.ConeGeometry(0.05, 0.14, 5)
        tip.rotateZ(-Math.PI / 2)
        tip.translate(0.283, 0, 0)
        tip.rotateY(a)
        tip.rotateZ(((i % 3) - 1) * 0.5)
        tip.translate(0, 0.3, 0)
        pieces.push(paint(tip, '#5f9a3a'))
      }
      for (const x of [-0.08, 0.08]) {
        pieces.push(paint(at(ico(0.06, 1), x, 0.36, 0.2), '#ffffff'))
        pieces.push(paint(at(ico(0.028, 0), x, 0.36, 0.255), '#2a211c'))
      }
      for (const s of [-1, 1]) {
        pieces.push(stem([s * 0.024, 0.413, 0.22], [s * 0.123, 0.452, 0.174], 0.018, '#30492c'))
        pieces.push(pebble([s * 0.144, 0.251, 0.191], [0.039, 0.031, 0.017], '#549441'))
      }
      pieces.push(pebble([0, 0.254, 0.24], [0.068, 0.027, 0.017], '#2c593b'))
      return { pieces }
    }
  },
  {
    id: 'ladder',
    cn: '梯子',
    note: '一架 3 米的木梯（竖着放，靠墙、搭坑边用就转一转）',
    build: () => {
      const pieces: Piece[] = []
      for (const x of [-0.25, 0.25]) pieces.push(paint(at(box(0.07, 3, 0.07), x, 1.5, 0), '#a8743f'))
      for (let i = 0; i < 9; i += 1) pieces.push(paint(at(box(0.5, 0.05, 0.05), 0, 0.3 + i * 0.32, 0), '#8a5a2a'))
      for (const x of [-0.25, 0.25]) {
        for (const y of [0.062, 2.94]) pieces.push(paint(at(box(0.086, 0.12, 0.086), x, y, 0), '#524848'))
        for (let i = 0; i < 9; i++) pieces.push(pebble([x, 0.3 + i * 0.32, 0.034], [0.016, 0.016, 0.009], '#403539', 0, 0))
      }
      return { pieces }
    }
  },
  {
    id: 'pill',
    cn: '药丸',
    note: '一颗胶囊药（约 0.6 米长，红白两色，躺在地上）',
    build: () => {
      const pieces: Piece[] = []
      const half = (y0: number, color: string): void => {
        pieces.push(paint(at(cyl(0.12, 0.12, 0.2, 20), 0, y0, 0), color))
        const cap = new THREE.SphereGeometry(0.12, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2)
        if (y0 < 0) cap.rotateX(Math.PI)
        cap.translate(0, y0 + (y0 < 0 ? -0.1 : 0.1), 0)
        pieces.push(paint(cap, color))
      }
      half(0.1, '#e8573a')
      half(-0.1, '#fff6df')
      pieces.push(paint(cyl(0.124, 0.124, 0.012, 20), '#aa5c52'))
      pieces.push(pebble([-0.069, 0.108, 0.096], [0.014, 0.095, 0.009], '#ffa88b'))
      return { pieces: pieces.map((p) => at(p, 0, 0.12, 0, 0, 0, Math.PI / 2)) }
    }
  },
  {
    id: 'cross',
    cn: '医疗十字',
    note: '一个红色的医疗十字（立着，约 1 米）',
    build: () => {
      const contour: [number, number][] = [[-0.15, 0], [0.15, 0], [0.15, 0.35], [0.5, 0.35], [0.5, 0.65], [0.15, 0.65],
        [0.15, 1], [-0.15, 1], [-0.15, 0.65], [-0.5, 0.65], [-0.5, 0.35], [-0.15, 0.35]]
      const shape = new THREE.Shape(contour.map(([x, y]) => new THREE.Vector2(x, y)))
      const cross = new THREE.ExtrudeGeometry(shape, { depth: 0.137, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 })
      return { pieces: [paint(cross.translate(0, 0.02, -0.0685), '#e8473a')] }
    }
  },
  {
    id: 'flame',
    cn: '火苗',
    note: '一团卡通火苗（橙色外焰 + 黄色内焰，约 1 米高）',
    build: () => {
      const tongue = (x: number, z: number, w: number, h: number, lean: number, color: string): Piece => {
        const g = new THREE.LatheGeometry([new THREE.Vector2(0, 0), new THREE.Vector2(w * 0.73, h * 0.08),
          new THREE.Vector2(w, h * 0.28), new THREE.Vector2(w * 0.82, h * 0.54), new THREE.Vector2(w * 0.42, h * 0.75),
          new THREE.Vector2(0, h)], 10)
        const p = g.getAttribute('position')
        for (let i = 0; i < p.count; i++) {
          const u = p.getY(i) / h
          p.setX(i, p.getX(i) + lean * u * u - 0.24 * w * Math.sin(2 * Math.PI * u))
        }
        g.computeVertexNormals()
        return paint(at(g.scale(1, 1, 0.74), x, 0, z), color)
      }
      return { pieces: [tongue(0, 0, 0.352, 1.07, -0.14, '#f06b31'), tongue(0.236, 0, 0.18, 0.696, 0.087, '#ed4f29'),
        tongue(-0.218, 0.057, 0.16, 0.567, -0.123, '#fa8731'), tongue(0, 0.2, 0.206, 0.67, 0.073, '#ffc539'),
        tongue(0.02, 0.301, 0.109, 0.36, -0.043, '#fff0a1')] }
    }
  },
  ...MOLECULES.map((m) => ({
    id: `mol-${m.id}`,
    cn: `分子·${m.cn}`,
    note: `${m.cn}（${m.formula}）的球棍模型（约 1.2 米宽，原点在分子中心，悬空放）`,
    build: () => ({ pieces: moleculePieces(m) })
  }))
]

export const LOWPOLY_MODELS: ReadonlyArray<{ file: string; id: string; name: string; note: string }> = SPECS.map((s) => ({ file: `${LOWPOLY_PREFIX}${s.id}`, id: s.id, name: s.cn, note: s.note }))

export function lowpolyName(file: string): string | null {
  const id = file.startsWith(LOWPOLY_PREFIX) ? file.slice(LOWPOLY_PREFIX.length) : ''
  return SPECS.find((s) => s.id === id)?.cn ?? null
}

export function buildLowpolyAsset(file: string): ModelAsset {
  const id = file.slice(LOWPOLY_PREFIX.length)
  const spec = SPECS.find((s) => s.id === id)
  if (!spec) throw new Error(`没有这个内置低多边形模型：${id}`)
  const seed = id.split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7)
  const built = spec.build(mulberry(seed))
  const hasUv = built.pieces.every((p) => p.getAttribute('uv'))
  if (!hasUv) for (const p of built.pieces) p.deleteAttribute('uv')
  const geometry = built.pieces.length === 1 ? (built.pieces[0] as Piece) : mergeGeometries(built.pieces, false)
  if (!geometry) throw new Error(`内置模型 ${id} 合并几何失败`)
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  const parts = new Map<string, ModelPart>([['body', { id: 'body', name: spec.cn, geometry, material: null }]])
  const textures: THREE.Texture[] = built.map ? [built.map()] : []
  const bb = geometry.boundingBox as THREE.Box3
  const materialOf = (partId: string): MaterialInfo | null =>
    partId === 'body'
      ? {
        name: spec.cn,
        color: '#ffffff',
        metalness: 0,
        roughness: 0.9,
        emissive: '#000000',
        emissiveIntensity: 1,
        opacity: 1,
        alphaMode: 'opaque',
        alphaCutoff: 0.5,
        doubleSided: id === 'field' || id === 'meadow',
        vertexColors: true,
        normalScale: 1,
        aoIntensity: 1,
        maps: textures.length ? { map: { index: 0, repeat: [1, 1], offset: [0, 0], rotation: 0, channel: 0, wrap: 'repeat' } } : {}
      }
      : null
  return {
    path: file,
    format: 'gltf',
    parts,
    partOrder: ['body'],
    nodes: [{ path: id, name: spec.cn, position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], parts: ['body'], light: null, camera: null, children: [] }],
    textures,
    bounds: { min: [bb.min.x, bb.min.y, bb.min.z], max: [bb.max.x, bb.max.y, bb.max.z] },
    animations: 0,
    materialOf,
    cameraPose: () => null
  }
}
