/** 微缩模型使用米作单位。合批到顶点色网格，每件模型只用一次绘制。 */
import * as T from 'three'

type V = [number, number, number]
const TAU = Math.PI * 2
export class PaintedMesh {
  xyz: number[] = []
  rgb: number[] = []
  private light = new T.Vector3(-0.61, 0.78, 0.36).normalize()
  private a = new T.Vector3()
  private b = new T.Vector3()
  private c = new T.Vector3()
  private col = new T.Color()
  add(g: T.BufferGeometry, color: string, x: number, y: number, z: number, rot: V = [0, 0, 0]) {
    const pos = g.getAttribute('position')
    const matrix = new T.Matrix4().makeRotationFromEuler(new T.Euler(...rot, 'YXZ')).setPosition(x, y, z)
    this.col.set(color)
    if (T.ColorManagement.enabled) this.col.convertLinearToSRGB()
    const { r, g: green, b } = this.col
    const index = g.index
    const count = index?.count ?? pos.count
    for (let i = 0; i < count; i += 3) {
      this.a.fromBufferAttribute(pos, index ? index.getX(i) : i).applyMatrix4(matrix)
      this.b.fromBufferAttribute(pos, index ? index.getX(i + 1) : i + 1).applyMatrix4(matrix)
      this.c.fromBufferAttribute(pos, index ? index.getX(i + 2) : i + 2).applyMatrix4(matrix)
      for (const p of [this.a, this.b, this.c]) this.xyz.push(p.x, p.y, p.z)
      const d = this.b.sub(this.a).cross(this.c.sub(this.a)).normalize().dot(this.light)
      const k = 0.76 + Math.max(-0.65, d) * 0.33
      for (let j = 0; j < 3; j++) this.rgb.push(r * k, green * k, b * (0.13 + 0.85 * k))
    }
    g.dispose()
  }
  box(color: string, x: number, y: number, z: number, w: number, h: number, d: number, rot?: V) {
    this.add(new T.BoxGeometry(w, h, d), color, x, y, z, rot)
  }
  drum(color: string, x: number, y: number, z: number, top: number, base: number, h: number, rot?: V, sides = 16) {
    this.add(new T.CylinderGeometry(top, base, h, sides), color, x, y, z, rot)
  }
  ball(color: string, x: number, y: number, z: number, r: number, height = r, depth = r) {
    this.add(new T.SphereGeometry(1, 20, 14).scale(r, height, depth), color, x, y, z)
  }
  mesh() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.xyz, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.rgb, 3))
    g.computeBoundingSphere()
    g.computeBoundingBox()
    return new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }))
  }
}
export const person = (s: string) => ['olive', 'press', 'straw', 'medic'].includes(s)
export function miniature(kind: string, ink: string, simple: boolean) {
  const p = new PaintedMesh()
  const box = p.box.bind(p),
    drum = p.drum.bind(p),
    ball = p.ball.bind(p)
  const dark = '#263237',
    wood = '#aa6035',
    rim = '#f1dab0'
  if (person(kind)) {
    const straw = kind === 'straw' || kind === 'medic'
    const helmet = straw ? '#eab254' : '#747744'
    const cloth = straw ? '#483933' : '#5b6839'
    const neck = straw ? '#cd4323' : '#548099'
    if (!simple) {
      drum('#463326', 0, 0.045, 0, 0.655, 0.625, 0.09)
      drum(ink, 0, 0.135, 0, 0.64, 0.66, 0.14)
      drum('#d69b58', 0, 0.211, 0, 0.56, 0.6, 0.03)
      drum(cloth, 0, 0.65, 0, 0.336, 0.521, 0.88)
      drum('#352920', 0, 0.263, 0, 0.51, 0.525, 0.08)
      drum(neck, 0, 0.982, 0, 0.405, 0.419, 0.18)
      for (const side of [-1, 1]) {
        const length = side === 1 ? 0.456 : 0.33
        box(neck, side * 0.11, 0.948 - length / 2, 0.439, 0.15, length, 0.084, [0.19, 0, side * 0.21])
        if (straw)
          for (let i = 0; i < 3; i++)
            box(rim, side * (0.133 - i * 0.015), 0.98 - length + 0.065 + i * 0.08, 0.489 - i * 0.014, 0.145, 0.026, 0.017, [
              0.19,
              0,
              side * 0.21
            ])
      }
      ball(neck, 0, 0.948, 0.435, 0.104, 0.095, 0.081)
      if (!straw) {
        box('#927040', -0.27, 0.605, 0.327, 0.085, 0.78, 0.06, [0.23, -0.41, -0.15])
        box('#493826', -0.32, 0.45, 0.362, 0.23, 0.23, 0.15, [0, -0.38, 0])
        box('#bd8c55', -0.32, 0.511, 0.378, 0.23, 0.061, 0.152, [0, -0.38, 0])
      }
      if (kind === 'press' || kind === 'medic') {
        const medic = kind === 'medic'
        box(medic ? '#793e25' : dark, -0.016, 0.58, 0.5, 0.55, 0.36, 0.195)
        box(medic ? '#974926' : '#bbbbad', -0.016, 0.734, 0.5, 0.565, 0.074, 0.212)
        if (medic) {
          box('#fff7e6', -0.016, 0.584, 0.612, 0.255, 0.073, 0.026)
          box('#fff7e6', -0.016, 0.584, 0.613, 0.073, 0.255, 0.028)
        } else {
          drum('#cec7ac', 0, 0.565, 0.622, 0.135, 0.147, 0.114, [Math.PI / 2, 0, 0])
          drum('#1c262b', 0, 0.565, 0.686, 0.104, 0.111, 0.031, [Math.PI / 2, 0, 0])
          ball('#bde5df', -0.033, 0.602, 0.705, 0.032)
          box('#22282b', 0.16, 0.783, 0.51, 0.09, 0.056, 0.08)
        }
      }
      return p.mesh()
    }
    ball(ink, 0, 0, 0, 0.505)
    const skinVertices = p.rgb.length / 3
    for (const sign of [-1, 1]) {
      ball('#221913', sign * 0.151, -0.014, 0.48, 0.05, 0.081, 0.038)
      ball('#fff9e8', sign * 0.151 - 0.012, 0.022, 0.514, 0.014, 0.016, 0.012)
    }
    if (straw) {
      drum('#9e5d26', 0, 0.207, 0, 0.665, 0.715, 0.049, undefined, 24)
      drum(helmet, 0, 0.438, 0, 0.034, 0.721, 0.44, undefined, 24)
      drum('#f8d58b', 0, 0.229, 0, 0.699, 0.727, 0.031, undefined, 24)
      for (let i = 0; i < 12; i++) {
        const a = (TAU * i) / 12
        box('#ffe5a4', 0.355 * Math.sin(a), 0.453, 0.355 * Math.cos(a), 0.016, 0.013, 0.772, [0.565, a, 0])
      }
      drum('#bd772b', 0, 0.66, 0, 0.021, 0.054, 0.04)
    } else {
      p.add(new T.SphereGeometry(0.564, 24, 9, 0, TAU, 0, Math.PI / 2).scale(1, 0.85, 1), helmet, 0, 0.21, 0)
      drum('#3b2f21', 0, 0.308, 0, 0.556, 0.578, 0.108)
      drum('#b99c5c', 0, 0.259, 0, 0.572, 0.576, 0.018)
      drum(helmet, 0, 0.201, 0, 0.575, 0.622, 0.093)
      drum('#414224', 0, 0.148, 0, 0.614, 0.624, 0.024)
      if (kind === 'press') box('#fff3cc', -0.24, 0.385, 0.504, 0.209, 0.192, 0.039, [-0.236, -0.452, 0.18])
    }
    const head = p.mesh()
    head.userData.skinVertices = skinVertices
    return head
  } else if (kind === 'truck') {
    box('#313836', 0, 0.63, 0, 5.95, 0.4, 2.27)
    box(ink, 1.09, 1.38, 0, 1.43, 1.84, 2.22)
    box(ink, 2.38, 1.05, 0, 1.2, 0.93, 2.04)
    box('#4e4734', -1.3, 1, 0, 3.56, 0.62, 2.38)
    box('#af9061', -1.32, 1.77, 0, 3.51, 1.21, 2.32)
    drum('#c3a778', -1.32, 2.28, 0, 1.165, 1.165, 3.53, [0, 0, Math.PI / 2], 10)
    box('#c4a674', -1.32, 2.22, 0, 3.53, 0.6, 2.32)
    for (let i = -1; i <= 1; i++) drum('#8a613f', -1.32 + i * 1.4, 2.28, 0, 1.186, 1.186, 0.075, [0, 0, Math.PI / 2], 10)
    box('#554634', -3.109, 1.785, 0, 0.057, 1.25, 1.966)
    for (const s of [-1, 1]) {
      box('#2c2d25', 0.961, 0.624, 1.292 * s, 1.549, 0.132, 0.333)
      box('#b4c0a8', 1.341, 1.917, s * 1.149, 0.048, 0.585, 0.063)
    }
    box('#37454b', 1.82, 1.9, 0, 0.04, 0.57, 1.99)
    box(ink, 1.86, 1.9, 0, 0.07, 0.6, 0.07)
    box(ink, 1.09, 2.3, 0, 1.55, 0.16, 2.34)
    box('#252a26', 3, 1, 0, 0.1, 0.6, 1.06)
    for (let j = -3; j <= 3; j++) box('#777047', 3.07, 1, j * 0.14, 0.05, 0.57, 0.045)
    for (const s of [-1, 1]) {
      box('#24383a', 1.06, 1.9, s * 1.12, 0.98, 0.61, 0.04)
      ball('#ffe5a0', 3.03, 1.1, 0.81 * s, 0.13)
      for (const a of [-2.46, -1.3, 2.1]) {
        drum('#27282a', a, 0.51, s * 1.1, 0.525, 0.525, 0.38, [Math.PI / 2, 0, 0])
        drum(ink, a, 0.51, s * 1.3, 0.26, 0.26, 0.05, [Math.PI / 2, 0, 0])
      }
    }
  } else if (kind === 'palm') {
    // 弯曲的树干和叶脊按同一条轴线布置，叶片从冠心向下折。
    const angle = 0.098
    drum('#92653c', 0, 3.986, 0, 0.165, 0.294, 8.07, [0, 0, angle], 9)
    for (let i = 0; i < 9; i++) {
      const h = 0.57 + i * 0.829,
        rad = 0.315 - i * 0.0129
      drum('#614126', (3.986 - h) * Math.tan(angle), h, 0, rad, rad + 0.012, 0.104, [0, 0, angle], 9)
    }
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4,
        up = (i % 3) * 0.55
      const leaf: V[] = [
        [0, 0, 0],
        [0, 0.72 + up, 0.98],
        [0, 0.8 + up, 2.2],
        [0, 0.32 + up, 3.36],
        [0, -1.02 + up, 4.43]
      ]
      const pts: number[] = []
      for (const s of [-1, 1]) {
        const edge = (n: number): V => [s * [0, 0.54, 0.8, 0.61, 0][n], leaf[n][1] - 0.28, leaf[n][2] - 0.17]
        for (let j = 0; j < 4; j++) {
          const strip = [leaf[j], edge(j), leaf[j + 1], leaf[j + 1], edge(j), edge(j + 1)]
          if (s > 0) strip.reverse()
          for (const pt of strip) pts.push(...pt)
        }
      }
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
      p.add(g, [ink, '#94a634', '#56792e'][i % 3], -0.39, 7.74, 0, [0, a, 0.08 * Math.sin(i)])
    }
    for (let i = -1; i <= 1; i++) ball('#cf8c2d', i * 0.447 - 0.38, 7.43, 0.314, 0.364, 0.468, 0.358)
    for (let i = 0; i < 8; i++)
      p.add(
        new T.OctahedronGeometry(1).scale(0.43, 0.26, 1.35),
        i % 2 ? ink : '#578536',
        Math.cos(i * 2.4) * 0.69 + 0.36,
        0.32,
        Math.sin(i * 2.4) * 0.69,
        [0.24, Math.PI / 2 - i * 2.4, 0]
      )
  } else if (kind === 'grove') {
    for (let i = 0; i < 10; i++) {
      const a = i * 2.4,
        dx = Math.cos(a) * ((i % 3) + 0.65) * 1.25,
        dz = Math.sin(a) * 1.4
      const h = 1.04 + Math.sin(i * 8.1) * 0.47
      p.add(new T.DodecahedronGeometry(1).scale(1.28, h, 1.13), [ink, '#869839', '#4f732e'][i % 3], dx, h * 0.41, dz, [
        a * 0.08,
        a,
        0.09
      ])
      for (let j = -1; j <= 1; j++)
        p.add(new T.OctahedronGeometry(1).scale(0.246, 0.9, 0.181), '#a9af46', dx + j * 0.38, 0.65, dz + 1.05, [0.31, a, j * 0.63])
    }
  } else if (kind === 'hut' || kind === 'tent') {
    const tent = kind === 'tent'
    if (!tent) {
      box('#d29a51', 0, 1.65, 0, 7, 3.3, 5)
      for (const x of [-3.2, -1, 1, 3.2]) box('#70412b', x, 1.7, 2.52, 0.18, 3.4, 0.22)
      box('#603c26', 0, 1.34, 2.55, 1.62, 2.68, 0.12)
      for (const x of [-2.1, 2.1]) box('#694427', x, 1.94, 2.55, 1.15, 1.16, 0.14)
    }
    for (const s of [-1, 1])
      box(ink, 0, tent ? 1.4 : 3.8, s * (tent ? 1.17 : 1.56), 8.4, 0.32, tent ? 3.85 : 3.97, [s * (tent ? 0.88 : 0.61), 0, 0])
    if (!tent)
      for (const s of [-1, 1])
        for (let i = 0; i < 16; i++) {
          box(i % 3 ? '#e4ac56' : '#eec975', i * 0.5 - 3.75, 4.027, s * 1.638, 0.136, 0.088, 4.006, [s * 0.61, 0, 0])
        }
    if (!tent) box('#b27435', 0, 4.971, 0, 8.61, 0.314, 0.363)
    const cap = new T.CylinderGeometry(tent ? 1.86 : 2.18, tent ? 1.86 : 2.18, 7, 3)
    p.add(cap.rotateZ(-Math.PI / 2).rotateX(-Math.PI / 2), tent ? '#454b31' : '#b6783b', 0, tent ? 0.9 : 3.18, 0)
  } else if (kind === 'bridge') {
    for (const s of [-1, 1]) {
      box('#714124', 0, 0.34, s * 1.28, 13.39, 0.51, 0.23)
      for (let i = -3; i <= 3; i++) {
        drum(wood, i * 2, 0.98, s * 1.579, 0.142, 0.172, 2.19, undefined, 9)
        drum('#efbb70', i * 2, 2.109, s * 1.579, 0.151, 0.154, 0.085, undefined, 9)
        drum('#512f16', i * 2, 1.488, s * 1.579, 0.162, 0.164, 0.132)
      }
      box('#ac6731', 0, 1.8, s * 1.58, 12.5, 0.216, 0.201)
      box('#e7aa5e', 0, 1.917, s * 1.58, 12.5, 0.05, 0.216)
    }
    for (let i = 0; i < 22; i++) box(i % 4 === 0 ? ink : i % 2 ? '#c17d42' : '#d89954', i * 0.6 - 6.3, 0.62, 0, 0.574, 0.27, 3.44)
  } else if (kind === 'boat') {
    // 横剖面从龙骨向舷缘展开，艏艉上翘，连续三角面避免台阶形侧边。
    const rib = (t: number, side: number, h: number): V => [
      t * 5.9,
      0.08 + 0.85 * h + 0.78 * t ** 4,
      side * (1.09 + 0.51 * h) * (1 - 0.968 * t * t)
    ]
    const quad = (ink: string, a: V, b: V, c: V, d: V) => {
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3))
      p.add(g, ink, 0, 0, 0)
    }
    for (let i = 0; i < 18; i++) {
      const a = i / 9 - 1,
        b = (i + 1) / 9 - 1
      for (const s of [-1, 1]) {
        quad('#884324', rib(a, s, 0), rib(b, s, 0), rib(b, s, 0.84), rib(a, s, 0.84))
        quad('#e1a75b', rib(a, s, 0.84), rib(b, s, 0.84), rib(b, s, 1), rib(a, s, 1))
        quad('#704125', rib(a, s, 1), rib(b, s, 1), rib(b, s * 0.91, 1), rib(a, s * 0.91, 1))
      }
      quad(i % 2 ? '#d09652' : '#bc763d', rib(a, -1, 0.56), rib(b, -1, 0.56), rib(b, 1, 0.56), rib(a, 1, 0.56))
    }
    for (const s of [-1, 1]) {
      box('#603821', s * 3.48, 0.859, 0, 0.475, 0.153, 1.82)
      box('#70442b', -0.76, 0.889, s * 1.19, 4.72, 0.46, 0.17)
    }
    // 雨篷沿船长弯成半圆，保留开口、骨架和明暗面。
    function arch(x: number, r: number, w: number, col: string) {
      const g = new T.CylinderGeometry(r, r, w, 14, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).scale(1, 0.86, 1)
      p.add(g, col, x, 0.929, 0)
    }
    arch(-0.76, 1.396, 4.74, ink)
    for (let j = 0; j < 5; j++) arch(-3.12 + j * 1.18, 1.435, 0.093, '#6c3e20')
    box('#8d4925', 2.3, 0.873, 0.143, 0.943, 0.711, 0.932)
    for (const side of [-1, 1]) box('#e1b674', 2.3 + side * 0.314, 0.89, 0.143, 0.083, 0.73, 0.971)
  } else if (kind === 'crate') {
    for (let i = 0; i < 5; i++) {
      const x = i === 4 ? 0 : (i % 2) * 1.45 - 0.73,
        y = i === 4 ? 1.86 : 0.62,
        z = i === 4 ? 0 : i < 2 ? -0.67 : 0.67
      box(ink, x, y, z, 1.38, 1.22, 1.29)
      for (const s of [-1, 1]) {
        box('#74441f', x + 0.49 * s, y, z, 0.121, 1.27, 1.34)
        box('#db9952', x, y + 0.492 * s, z, 0.927, 0.11, 1.313)
      }
      box('#754222', x, y + 0.622, z, 1.07, 0.066, 0.097, [0, 0.727, 0])
    }
  } else {
    drum(ink, 0, 0.07, 0, 0.5, 0.5, 0.14)
    drum('#fff8df', 0, 0.15, 0, 0.31, 0.31, 0.04)
  }
  return p.mesh()
}
