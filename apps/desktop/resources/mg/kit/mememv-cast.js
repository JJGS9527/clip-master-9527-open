/**
 * 音乐场景 表情包 MV（mememv.js）的角色：low poly 的猫（圆角方头、表情包脸渐融到侧面毛色、
 * 立体耳朵、梨形身体、一体成形的手臂和脚爪、尾巴）、老鼠、普通人 NPC，外加二十多种配件。
 * 动作全是程序算的（按节拍：跳舞、摇摆、点头、甩头、弹吉他、打鼓、唱歌、走、跑、挥手、指天、漂浮、翻滚、转头、坐、开车…），
 * 每一帧只由时间决定。
 */
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import * as K from './intro3d-kit.js'
import * as T from './mememv-tex.js'

export const LEG = 0.26
export const BODY_H = 0.92
export const HEAD = { w: 1.0, h: 0.86, d: 0.82, r: 0.2 }
/** 猫脸中心离地多高（镜头对脸用） */
export const FACE_Y = LEG + BODY_H + HEAD.h * 0.5
export const TOP_Y = LEG + BODY_H + HEAD.h

const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.85, metalness: 0 }, o))
const BLACK = () => std({ color: '#070707', roughness: 0.92 })
export function strHash(s) {
  let h = 2166136261
  for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return h >>> 0
}

// ── 方块头：正面投影表情，沿圆角渐融到覆盖整个头型的底纹 ──────────────

const headGeoCache = new Map()
function headGeometry(w, h, d, r, seg = 2) {
  const key = [w, h, d, r, seg].join('|')
  if (!headGeoCache.has(key)) headGeoCache.set(key, new RoundedBoxGeometry(w, h, d, seg, r))
  return headGeoCache.get(key)
}

function headMaterial(face, coat, w, h, d) {
  const m = std({ map: face, roughness: 0.78 })
  m.onBeforeCompile = (shader) => {
    shader.uniforms.headCoat = { value: coat }
    shader.uniforms.headSize = { value: new THREE.Vector3(w, h, d) }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 headPoint;\nvarying vec3 headNormal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nheadPoint = position;\nheadNormal = normal;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D headCoat;
        uniform vec3 headSize;
        varying vec3 headPoint;
        varying vec3 headNormal;`)
      .replace('#include <map_fragment>', `
        vec3 p = headPoint / headSize + 0.5;
        vec3 n = normalize(headNormal);
        vec3 weights = pow(abs(n), vec3(3.0));
        weights /= weights.x + weights.y + weights.z;
        vec4 fur = texture2D(headCoat, p.zy) * weights.x
                 + texture2D(headCoat, p.xz) * weights.y
                 + texture2D(headCoat, p.xy) * weights.z;
        float front = smoothstep(0.56, 0.92, p.z) * smoothstep(0.0, 0.72, n.z);
        diffuseColor *= mix(fur, texture2D(map, p.xy), front);`)
  }
  return m
}

function catEarGeometry() {
  // 三角耳的正反两面都有厚度，沿三条边闭合，耳根埋进头顶圆角内。
  const points = [[-0.17, 0, 0], [0.17, 0, 0], [0, 0.42, -0.025], [0, 0.15, 0.105], [0, 0.13, -0.09]]
  const faceUVs = [[0.035, 0.035], [0.965, 0.035], [0.5, 0.965], [0.5, 0.38], [0.5, 0.34]]
  const triangles = [0, 1, 3, 1, 2, 3, 2, 0, 3, 1, 0, 4, 2, 1, 4, 0, 2, 4]
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(triangles.flatMap((i) => points[i]), 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(triangles.flatMap((i) => faceUVs[i]), 2))
  g.addGroup(0, 9, 0)
  g.addGroup(9, 9, 1)
  g.computeVertexNormals()
  return g
}

function mouseEarGeometry(coat) {
  const g = new THREE.SphereGeometry(1, 12, 8)
  const pos = g.attributes.position
  const edge = new THREE.Color(coat.base)
  const pink = new THREE.Color('#e9a0af')
  const colors = []
  for (let i = 0; i < pos.count; i++) {
    const color = edge.clone().lerp(pink, THREE.MathUtils.smoothstep(pos.getZ(i), 0.48, 0.88))
    colors.push(color.r, color.g, color.b)
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  g.scale(0.27, 0.29, 0.085)
  return g
}

const BODY_PROFILE = [[0.001, 0], [0.3, 0.02], [0.42, 0.14], [0.46, 0.32], [0.43, 0.52], [0.36, 0.7], [0.27, 0.84], [0.2, 0.92], [0.001, 0.94]]
let bodyGeo = null
function bodyGeometry() {
  if (!bodyGeo) {
    bodyGeo = new THREE.LatheGeometry(BODY_PROFILE.map(([x, y]) => new THREE.Vector2(x, y)), 7)
    bodyGeo.scale(1, 1, 0.84)
  }
  return bodyGeo
}

function blobShadow() {
  const tex = T.memo('blob', () => {
    const c = T.mk(128, 128)
    const g = c.getContext('2d')
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64)
    gr.addColorStop(0, 'rgba(0,0,0,0.55)')
    gr.addColorStop(0.6, 'rgba(0,0,0,0.25)')
    gr.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = gr
    g.fillRect(0, 0, 128, 128)
    return T.toTex(c)
  })
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }))
  m.rotation.x = -Math.PI / 2
  m.position.y = 0.012
  m.renderOrder = 1
  return m
}

// ── 配件 ───────────────────────────────────────────────────────────
// 坐标：head 组原点在脖子上，头的中心在 y = HEAD.h / 2，正面朝 +z（z = HEAD.d / 2）

const geoCone = (r, h, s = 5) => new THREE.ConeGeometry(r, h, s)
const add = (parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
  const m = new THREE.Mesh(geo, mat)
  m.position.set(x, y, z)
  m.rotation.set(rx, ry, rz)
  parent.add(m)
  return m
}
const metal = (color, rough = 0.3) => std({ color, metalness: 0.85, roughness: rough })

const Hh = HEAD.h
const Hd = HEAD.d
const Hw = HEAD.w

export const ACC = {
  /** 黑色尖刺莫西干（头顶一排圆锥） */
  mohawk(A) {
    const m = std({ color: '#0d0d0f', roughness: 0.5 })
    for (let i = 0; i < 5; i++) {
      const h = 0.42 - Math.abs(i - 1.5) * 0.05
      add(A.head, geoCone(0.085, h), m, 0, Hh + h * 0.38, Hd * 0.32 - i * Hd * 0.17, -0.2 - i * 0.14, 0, 0)
    }
  },
  /** 满头尖刺 */
  spikes(A) {
    const m = std({ color: '#111114', roughness: 0.5 })
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2
      add(A.head, geoCone(0.08, 0.32), m, Math.cos(a) * 0.28, Hh + 0.08, Math.sin(a) * 0.24, Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6)
    }
  },
  /** 钉子皮项圈 */
  spikeCollar(A) {
    const leather = std({ map: T.fileTex('leather', [3, 0.5], '#2a2a2a'), roughness: 0.55 })
    const silver = metal('#d8dade', 0.25)
    add(A.neck, new THREE.TorusGeometry(0.29, 0.055, 6, 14), leather, 0, 0.0, 0, Math.PI / 2)
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.17
      const s = add(A.neck, geoCone(0.035, 0.12, 4), silver, Math.sin(a) * 0.35, 0, Math.cos(a) * 0.32)
      s.lookAt(Math.sin(a) * 2, 0, Math.cos(a) * 2)
      s.rotateX(Math.PI / 2)
    }
  },
  /** 链条项链（一节节扁环） */
  chain(A, o = {}) {
    const m = metal(o.color || '#e2c25a', 0.28)
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2
      const link = add(A.neck, new THREE.TorusGeometry(0.045, 0.013, 4, 8), m, Math.sin(a) * 0.32, -0.06 - Math.cos(a) * 0.05, Math.cos(a) * 0.29)
      link.rotation.y = a
      if (i % 2) link.rotation.x = Math.PI / 2
    }
  },
  /** 墨镜（两片圆镜片 + 横梁 + 镜腿） */
  sunglasses(A, o = {}) {
    const lens = std({ color: o.color || '#060608', roughness: 0.08, metalness: 0.7 })
    const frame = std({ color: '#111', roughness: 0.4 })
    const y = Hh * 0.56
    const z = Hd / 2 + 0.035
    for (const s of [-1, 1]) add(A.head, new THREE.CylinderGeometry(0.15, 0.15, 0.03, 14), lens, s * 0.2, y, z, Math.PI / 2)
    add(A.head, new THREE.BoxGeometry(0.14, 0.03, 0.03), frame, 0, y + 0.04, z)
    for (const s of [-1, 1]) add(A.head, new THREE.BoxGeometry(0.025, 0.025, Hd * 0.75), frame, s * (Hw / 2 + 0.01), y + 0.03, Hd * 0.1)
  },
  /** 圆框眼镜 */
  glasses(A, o = {}) {
    const frame = metal(o.color || '#2b2420', 0.35)
    const glass = new THREE.MeshStandardMaterial({ color: '#cfe6ff', transparent: true, opacity: 0.18, roughness: 0.05, metalness: 0.1 })
    const y = Hh * 0.56
    const z = Hd / 2 + 0.03
    for (const s of [-1, 1]) {
      add(A.head, new THREE.TorusGeometry(0.135, 0.018, 6, 18), frame, s * 0.2, y, z)
      add(A.head, new THREE.CircleGeometry(0.13, 14), glass, s * 0.2, y, z)
    }
    add(A.head, new THREE.BoxGeometry(0.12, 0.02, 0.02), frame, 0, y + 0.03, z)
    for (const s of [-1, 1]) add(A.head, new THREE.BoxGeometry(0.02, 0.02, Hd * 0.75), frame, s * (Hw / 2 + 0.01), y + 0.03, Hd * 0.1)
  },
  /** 宽檐帽（+ 羽毛） */
  wideHat(A, o = {}) {
    const felt = std({ map: T.fileTex('felt', [2, 1], o.color || '#1d1b1c'), roughness: 0.9 })
    const band = std({ color: o.band || '#7a1418', roughness: 0.6 })
    const g = new THREE.Group()
    g.position.set(0, Hh - 0.02, -0.02)
    g.rotation.x = -0.08
    A.head.add(g)
    add(g, new THREE.CylinderGeometry(0.8, 0.8, 0.035, 18), felt, 0, 0.02, 0)
    add(g, new THREE.CylinderGeometry(0.36, 0.41, 0.36, 14), felt, 0, 0.2, 0)
    add(g, new THREE.CylinderGeometry(0.415, 0.415, 0.08, 14), band, 0, 0.07, 0)
    if (o.feather !== false) {
      const f = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.55), new THREE.MeshStandardMaterial({ map: T.featherTex(o.featherColor || '#f4f2ee', '#d9d4ca'), transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.9 }))
      f.position.set(0.36, 0.3, -0.08)
      f.rotation.set(0, 0.6, -0.5)
      g.add(f)
    }
  },
  /** 草帽 */
  strawHat(A) {
    const straw = std({ map: T.rep(T.strawTex(), 4, 2), roughness: 0.95 })
    const band = std({ color: '#2a2a6a', roughness: 0.6 })
    const g = new THREE.Group()
    g.position.set(0, Hh - 0.02, -0.02)
    A.head.add(g)
    add(g, new THREE.CylinderGeometry(0.78, 0.78, 0.03, 18), straw, 0, 0.02, 0)
    add(g, new THREE.CylinderGeometry(0.34, 0.4, 0.3, 14), straw, 0, 0.17, 0)
    add(g, new THREE.CylinderGeometry(0.405, 0.405, 0.06, 14), band, 0, 0.06, 0)
  },
  /** 鸭舌帽（back:true 反戴） */
  cap(A, o = {}) {
    const cloth = std({ map: T.rep(T.twillTex(o.color || '#2a4a8a'), 3, 2), roughness: 0.85 })
    const g = new THREE.Group()
    g.position.set(0, Hh - 0.12, 0)
    if (o.back) g.rotation.y = Math.PI
    A.head.add(g)
    const dome = add(g, new THREE.SphereGeometry(0.54, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), cloth, 0, 0, 0)
    dome.scale.set(1, 0.55, 0.9)
    add(g, new THREE.BoxGeometry(0.66, 0.035, 0.42), cloth, 0, 0.02, Hd / 2 + 0.1, 0.12)
    add(g, new THREE.SphereGeometry(0.05, 6, 4), cloth, 0, 0.3, 0)
  },
  /** 黑猫头套（毛线帽 + 猫耳） */
  catHood(A, o = {}) {
    const knit = std({ map: T.rep(T.knitTex(o.color || '#1b1b1d'), 4, 3), roughness: 0.95 })
    const dome = add(A.head, new THREE.SphereGeometry(0.62, 12, 7, 0, Math.PI * 2, 0, Math.PI / 2), knit, 0, Hh - 0.18, -0.03)
    dome.scale.set(0.95, 0.62, 0.8)
    for (const s of [-1, 1]) add(A.head, geoCone(0.15, 0.3, 4), knit, s * 0.3, Hh + 0.12, -0.02, 0, Math.PI / 4, -s * 0.3)
  },
  /** 猫耳发箍 */
  earBand(A, o = {}) {
    const m = std({ color: o.color || '#141414', roughness: 0.5 })
    const pink = std({ color: '#f2a6b4', roughness: 0.7 })
    const band = add(A.head, new THREE.TorusGeometry(0.5, 0.025, 5, 16, Math.PI), m, 0, Hh * 0.62, 0.05)
    band.rotation.set(0, 0, 0)
    band.scale.set(1, 0.9, 1)
    for (const s of [-1, 1]) {
      add(A.head, geoCone(0.12, 0.24, 4), m, s * 0.26, Hh + 0.13, 0.05, 0, Math.PI / 4, -s * 0.25)
      add(A.head, geoCone(0.07, 0.15, 4), pink, s * 0.26, Hh + 0.12, 0.11, 0, Math.PI / 4, -s * 0.25)
    }
  },
  /** 蘑菇帽 */
  mushroomHat(A) {
    const cap = std({ map: T.rep(T.spotTex(), 2, 1), roughness: 0.7 })
    const under = std({ color: '#efe3cc', roughness: 0.9 })
    const d = add(A.head, new THREE.SphereGeometry(0.74, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), cap, 0, Hh - 0.08, 0)
    d.scale.set(1, 0.62, 1)
    add(A.head, new THREE.CylinderGeometry(0.74, 0.5, 0.06, 14), under, 0, Hh - 0.1, 0)
  }
}

Object.assign(ACC, {
  /** 羽毛头冠（一圈蓝绿羽毛 + 透明小皇冠） */
  featherCrown(A, o = {}) {
    const tex = T.featherTex(o.color || '#2fb7a8', o.tip || '#3a6fd8')
    const fm = new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.25, side: THREE.DoubleSide, roughness: 0.8 })
    const g = new THREE.Group()
    g.position.set(0, Hh - 0.05, -0.05)
    A.head.add(g)
    const n = 11
    for (let i = 0; i < n; i++) {
      const a = (i / (n - 1) - 0.5) * 2.4
      const f = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.75), fm)
      f.geometry.translate(0, 0.37, 0)
      f.position.set(Math.sin(a) * 0.36, 0, -Math.cos(a) * 0.1)
      f.rotation.set(-0.15, a * 0.3, -a * 0.42)
      g.add(f)
    }
    ACC.tiara(A, { clear: true })
  },
  /** 皇冠 / 小王冠（clear:true 透明水晶） */
  tiara(A, o = {}) {
    const m = o.clear ? new THREE.MeshStandardMaterial({ color: '#dff4ff', transparent: true, opacity: 0.55, roughness: 0.05, metalness: 0.3 }) : metal('#e6b93a', 0.25)
    const g = new THREE.Group()
    g.position.set(0, Hh - 0.02, 0.02)
    A.head.add(g)
    add(g, new THREE.CylinderGeometry(0.3, 0.32, 0.1, 10, 1, true), m, 0, 0.04, 0)
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2
      add(g, geoCone(0.04, 0.16, 4), m, Math.sin(a) * 0.31, 0.16, Math.cos(a) * 0.31)
    }
    if (!o.clear) add(g, new THREE.IcosahedronGeometry(0.05, 0), std({ color: '#c0122a', roughness: 0.2 }), 0, 0.06, 0.32)
  },
  crown(A) {
    ACC.tiara(A, {})
  },
  /** 花环 */
  flowerCrown(A) {
    const cols = [['#ffffff', '#f2c21c'], ['#ffb3d1', '#f7e05a'], ['#ffe066', '#e07a1a'], ['#b9a2ff', '#f7e05a']]
    const leaf = std({ color: '#3e8a36', roughness: 0.8, side: THREE.DoubleSide })
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * Math.PI * 2
      const [p, c] = cols[i % cols.length]
      const f = new THREE.Mesh(new THREE.CircleGeometry(0.1, 8), new THREE.MeshStandardMaterial({ map: T.flowerTex(p, c), transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.8 }))
      f.position.set(Math.sin(a) * 0.45, Hh - 0.02, Math.cos(a) * 0.38)
      f.lookAt(Math.sin(a) * 3, Hh + 1.5, Math.cos(a) * 3)
      A.head.add(f)
      const l = add(A.head, new THREE.PlaneGeometry(0.08, 0.16), leaf, Math.sin(a + 0.2) * 0.44, Hh - 0.04, Math.cos(a + 0.2) * 0.37)
      l.rotation.set(1.2, a, 0)
    }
  },
  /** 领结（color） */
  bowtie(A, o = {}) {
    const m = std({ color: o.color || '#f2c21c', roughness: 0.55 })
    const g = new THREE.Group()
    g.position.set(0, -0.04, 0.33)
    A.neck.add(g)
    for (const s of [-1, 1]) {
      const c = add(g, geoCone(0.1, 0.2, 4), m, s * 0.1, 0, 0, 0, 0, s * Math.PI / 2)
      c.scale.set(1, 1, 0.5)
    }
    add(g, new THREE.BoxGeometry(0.06, 0.07, 0.06), m, 0, 0, 0.02)
  },
  /** 珠子项链 */
  beads(A, o = {}) {
    const cols = o.color ? [o.color] : ['#f4efe6', '#6fc3ff', '#ffd23a', '#ff6fa8', '#7be07b']
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2
      add(A.neck, new THREE.IcosahedronGeometry(0.05, 0), std({ color: cols[i % cols.length], roughness: 0.25, metalness: 0.1 }), Math.sin(a) * 0.32, -0.1 - Math.cos(a) * 0.06, Math.cos(a) * 0.29)
    }
  },
  /** 红玫瑰花束（抱在胸前，手臂会摆成抱花的姿势） */
  roses(A) {
    const g = new THREE.Group()
    g.position.set(0.04, BODY_H * 0.6, 0.42)
    g.rotation.set(0.35, 0, -0.35)
    A.hips.add(g)
    const paper = std({ map: T.fileTex('crumple', [1, 1], '#f4f1ea'), roughness: 0.9, side: THREE.DoubleSide })
    const wrap = add(g, new THREE.ConeGeometry(0.22, 0.6, 7, 1, true), paper, 0, 0, 0, Math.PI)
    wrap.scale.set(1, 1, 0.8)
    const rose = std({ map: T.roseTex(), roughness: 0.6 })
    const leaf = std({ color: '#2f6a2a', roughness: 0.7, side: THREE.DoubleSide })
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2
      const rr = i === 0 ? 0 : 0.12
      add(g, new THREE.DodecahedronGeometry(0.085, 0), rose, Math.sin(a) * rr, 0.33 + (i === 0 ? 0.04 : 0), Math.cos(a) * rr * 0.8, i, i * 2, 0)
    }
    for (let i = 0; i < 4; i++) add(g, new THREE.PlaneGeometry(0.08, 0.2), leaf, (i - 1.5) * 0.12, 0.25, 0.1, -0.6, 0, (i - 1.5) * 0.4)
    A.holds = 'roses'
  },
  /** 电吉他（kind:'v' 飞 V） */
  guitar(A, o = {}) {
    const g = new THREE.Group()
    const color = o.color || (o.kind === 'v' ? '#e8e8ea' : '#b8141c')
    const bodyM = std({ map: T.grimeTex(7, color, 0.18), roughness: 0.3, metalness: 0.1 })
    const dark = std({ color: '#1b1410', roughness: 0.6 })
    const chrome = metal('#d8d8d8', 0.2)
    const sh = new THREE.Shape()
    if (o.kind === 'v') {
      sh.moveTo(0, 0.1)
      sh.lineTo(-0.3, -0.55)
      sh.lineTo(-0.18, -0.6)
      sh.lineTo(0, -0.25)
      sh.lineTo(0.18, -0.6)
      sh.lineTo(0.3, -0.55)
      sh.lineTo(0, 0.1)
    } else {
      sh.moveTo(0, 0.12)
      sh.bezierCurveTo(0.2, 0.18, 0.22, -0.05, 0.16, -0.12)
      sh.bezierCurveTo(0.32, -0.25, 0.3, -0.55, 0, -0.56)
      sh.bezierCurveTo(-0.3, -0.55, -0.32, -0.25, -0.16, -0.12)
      sh.bezierCurveTo(-0.24, 0.02, -0.18, 0.2, 0, 0.12)
    }
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.07, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1, curveSegments: 6 })
    geo.translate(0, 0, -0.035)
    add(g, geo, bodyM)
    add(g, new THREE.BoxGeometry(0.07, 0.75, 0.04), dark, 0, 0.45, 0.02)
    add(g, new THREE.BoxGeometry(0.1, 0.16, 0.035), o.kind === 'v' ? bodyM : dark, 0, 0.88, 0.02)
    add(g, new THREE.BoxGeometry(0.13, 0.05, 0.02), chrome, 0, -0.22, 0.05)
    add(g, new THREE.BoxGeometry(0.13, 0.05, 0.02), chrome, 0, -0.08, 0.05)
    for (let i = 0; i < 4; i++) add(g, new THREE.BoxGeometry(0.004, 1.15, 0.004), chrome, (i - 1.5) * 0.014, 0.25, 0.065)
    g.position.set(0.02, BODY_H * 0.42, 0.44)
    g.rotation.set(0.1, 0, -1.05)
    A.hips.add(g)
    A.guitar = g
  },
  /** 话筒（拿在右手） */
  mic(A) {
    const g = new THREE.Group()
    add(g, new THREE.CylinderGeometry(0.03, 0.022, 0.24, 8), std({ color: '#1a1a1a', roughness: 0.4 }), 0, 0, 0)
    add(g, new THREE.IcosahedronGeometry(0.06, 1), metal('#c8c8cc', 0.45), 0, 0.15, 0)
    g.position.set(0, -0.5, 0.06)
    g.rotation.x = -0.5
    A.armR.add(g)
    A.mic = g
  }
})

Object.assign(ACC, {
  /** 假发（娃娃头 bob / 长发 long；split 左右两色，比如 '#1a1412' + split:'#e8c860'） */
  wig(A, o = {}) {
    const hm = std({ map: T.hairTex(o.color || '#4a2c1a', o.split || ''), roughness: 0.75 })
    const long = o.long === true
    const h = long ? Hh * 1.35 : Hh * 0.78
    const shell = add(A.head, new RoundedBoxGeometry(Hw + 0.14, h, Hd * 0.86, 2, 0.16), hm, 0, Hh + 0.07 - h / 2, -0.11)
    void shell
    add(A.head, new RoundedBoxGeometry(Hw + 0.1, 0.16, 0.16, 1, 0.06), hm, 0, Hh - 0.02, Hd / 2 - 0.05)
    if (long) for (const s of [-1, 1]) add(A.head, new THREE.BoxGeometry(0.14, h * 0.85, 0.3), hm, s * (Hw / 2 + 0.04), Hh - h * 0.45, Hd * 0.18)
  },
  /** 卷发（头顶一团小球） */
  curly(A, o = {}) {
    const hm = std({ map: T.hairTex(o.color || '#2a1a10'), roughness: 0.8, flatShading: true })
    const r = K.rng(strHash(A.id) + 3)
    for (let i = 0; i < 16; i++) {
      const a = r() * Math.PI * 2
      const rr = r() * 0.42
      add(A.head, new THREE.IcosahedronGeometry(0.14 + r() * 0.05, 0), hm, Math.cos(a) * rr, Hh + 0.02 + r() * 0.1, Math.sin(a) * rr * 0.8 - 0.05)
    }
  },
  /** 香烟（嘴角一根 + 往上飘的烟） */
  cigarette(A) {
    const g = new THREE.Group()
    g.position.set(0.14, Hh * 0.27, Hd / 2 + 0.08)
    g.rotation.set(0, -0.5, -0.15)
    A.head.add(g)
    add(g, new THREE.CylinderGeometry(0.016, 0.016, 0.22, 6), std({ color: '#f2efe8', roughness: 0.8 }), 0.09, 0, 0, 0, 0, Math.PI / 2)
    add(g, new THREE.CylinderGeometry(0.017, 0.017, 0.03, 6), new THREE.MeshBasicMaterial({ color: '#ff6a1a' }), 0.2, 0, 0, 0, 0, Math.PI / 2)
    A.smoke = []
    const sm = T.smokeTex(3)
    for (let i = 0; i < 4; i++) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), new THREE.MeshBasicMaterial({ map: sm, transparent: true, depthWrite: false, opacity: 0.6 }))
      g.add(p)
      A.smoke.push({ m: p, k: i / 4, base: new THREE.Vector3(0.22, 0, 0) })
    }
  },
  /** 头戴耳机 */
  headphones(A, o = {}) {
    const m = std({ color: o.color || '#e8e8ea', roughness: 0.35 })
    const pad = std({ color: '#1a1a1a', roughness: 0.6 })
    const band = add(A.head, new THREE.TorusGeometry(Hw / 2 + 0.06, 0.035, 6, 16, Math.PI), m, 0, Hh * 0.5, 0)
    band.rotation.y = 0
    band.rotation.z = 0
    for (const s of [-1, 1]) {
      add(A.head, new THREE.CylinderGeometry(0.17, 0.17, 0.1, 12), m, s * (Hw / 2 + 0.05), Hh * 0.5, 0, 0, 0, Math.PI / 2)
      add(A.head, new THREE.CylinderGeometry(0.13, 0.13, 0.03, 12), pad, s * (Hw / 2 - 0.0), Hh * 0.5, 0, 0, 0, Math.PI / 2)
    }
  },
  /** 长胡子（下巴下面一撮） */
  beard(A, o = {}) {
    const hm = std({ map: T.hairTex(o.color || '#d8d4cc'), roughness: 0.9 })
    add(A.head, geoCone(0.3, 0.6, 7), hm, 0, -0.12, Hd * 0.3, Math.PI + 0.25, 0, 0)
  }
})

/** 配件名（中文别名也认） */
export const ACC_ALIAS = {
  莫西干: 'mohawk', 刺头: 'mohawk', 尖刺: 'spikes', 钉子项圈: 'spikeCollar', 项圈: 'spikeCollar', collar: 'spikeCollar', 链条: 'chain', 金链: 'chain',
  墨镜: 'sunglasses', 眼镜: 'glasses', 宽檐帽: 'wideHat', 礼帽: 'wideHat', hat: 'wideHat', 草帽: 'strawHat', 鸭舌帽: 'cap', 棒球帽: 'cap',
  猫头套: 'catHood', 毛线帽: 'catHood', 猫耳: 'earBand', 猫耳发箍: 'earBand', 蘑菇帽: 'mushroomHat', 羽毛头冠: 'featherCrown', 头冠: 'featherCrown',
  皇冠: 'crown', 王冠: 'crown', 花环: 'flowerCrown', 领结: 'bowtie', 蝴蝶结: 'bowtie', 珠子: 'beads', 项链: 'beads', 玫瑰: 'roses', 花束: 'roses',
  吉他: 'guitar', 飞V: 'guitarV', 话筒: 'mic', 麦克风: 'mic', 假发: 'wig', 长发: 'longHair', 卷发: 'curly', 香烟: 'cigarette', 烟: 'cigarette',
  耳机: 'headphones', 胡子: 'beard', 长胡子: 'beard'
}
/** 'guitarV' / 'longHair' 这类带参数的写法 */
function applyAcc(A, item) {
  const it = typeof item === 'string' ? { name: item } : item && typeof item === 'object' ? item : null
  if (!it) return
  let name = String(it.name || it.id || '')
  name = ACC_ALIAS[name] || name
  const o = Object.assign({}, it)
  if (name === 'guitarV') {
    name = 'guitar'
    o.kind = 'v'
  }
  if (name === 'longHair') {
    name = 'wig'
    o.long = true
  }
  const fn = ACC[name]
  if (typeof fn === 'function') fn(A, o)
}

// ── 角色 ───────────────────────────────────────────────────────────

const SPIN_Y = 1.1
const faceTexCache = new Map()
function faceTexture(canvas, key) {
  let t = faceTexCache.get(key)
  if (!t) {
    t = new THREE.CanvasTexture(canvas)
    t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = THREE.ClampToEdgeWrapping
    t.wrapT = THREE.ClampToEdgeWrapping
    t.anisotropy = 8
    faceTexCache.set(key, t)
  }
  return t
}

/** 普通人的脸（肤色、眉眼、胡茬、头发） */
function manFaceCanvas(seed) {
  return T.memo(`man|${seed}`, () => {
    const S = 256
    const c = T.mk(S, S)
    const g = c.getContext('2d')
    const r = K.rng(seed)
    const gr = g.createRadialGradient(S * 0.5, S * 0.45, S * 0.1, S * 0.5, S * 0.55, S * 0.7)
    gr.addColorStop(0, '#e9bf9a')
    gr.addColorStop(1, '#b98463')
    g.fillStyle = gr
    g.fillRect(0, 0, S, S)
    g.fillStyle = '#1e1612'
    g.fillRect(0, 0, S, S * 0.2)
    for (let i = 0; i < 40; i++) {
      g.beginPath()
      g.arc(r() * S, S * 0.2 + r() * 8, 6 + r() * 10, 0, Math.PI * 2)
      g.fill()
    }
    for (const s of [-1, 1]) {
      g.fillStyle = '#2a1d16'
      g.fillRect(S * (0.5 + s * 0.17) - 22, S * 0.36, 44, 8)
      g.fillStyle = '#f4f0ea'
      g.beginPath()
      g.ellipse(S * (0.5 + s * 0.17), S * 0.44, 18, 9, 0, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = '#2c1e14'
      g.beginPath()
      g.arc(S * (0.5 + s * 0.17), S * 0.44, 7, 0, Math.PI * 2)
      g.fill()
    }
    g.fillStyle = 'rgba(120,70,50,0.45)'
    g.beginPath()
    g.moveTo(S * 0.5, S * 0.45)
    g.lineTo(S * 0.46, S * 0.6)
    g.lineTo(S * 0.53, S * 0.6)
    g.fill()
    g.strokeStyle = '#7a3a30'
    g.lineWidth = 5
    g.beginPath()
    g.moveTo(S * 0.42, S * 0.71)
    g.quadraticCurveTo(S * 0.5, S * 0.75, S * 0.58, S * 0.71)
    g.stroke()
    g.fillStyle = 'rgba(40,30,25,0.18)'
    for (let i = 0; i < 500; i++) g.fillRect(S * (0.28 + r() * 0.44), S * (0.64 + r() * 0.3), 2, 2)
    return c
  })
}

// 每圈指定高度、左右半径、前后深宽比和中心偏移。整个肢体用一张闭合曲面。
function limbGeometry(profile, sides) {
  const g = new THREE.LatheGeometry(profile.map(([y, radius]) => new THREE.Vector2(radius, y)), sides)
  const pos = g.attributes.position
  const uv = g.attributes.uv
  for (let i = 0; i < pos.count; i++) {
    const ring = Math.round(uv.getY(i) * (profile.length - 1))
    const [, , depth, center] = profile[ring]
    pos.setZ(i, pos.getZ(i) * depth + center)
  }
  g.computeVertexNormals()
  return g
}

function animalLeg(length, radius) {
  return limbGeometry([
    [-length, 0, 1, 0.048],
    [-length, radius * 0.76, 1.35, 0.044],
    [-length + 0.035, radius * 1.13, 1.36, 0.044],
    [-length + 0.082, radius * 1.05, 1.28, 0.039],
    [-length + 0.14, radius * 0.89, 1.16, 0.014],
    [0.035, radius * 1.07, 1.08, 0],
    [0.13, radius * 0.86, 1.04, 0],
    [0.16, 0, 1, 0]
  ], 10)
}

function limbs(A, hips, mat, o) {
  const animal = A.kind !== 'human'
  const armGeo = animal
    ? limbGeometry([
      [-o.armL - 0.105, 0, 1, 0.025],
      [-o.armL - 0.075, o.paw * 0.74, 1.02, 0.021],
      [-o.armL - 0.024, o.paw, 1.02, 0.017],
      [-o.armL + 0.071, o.armW * 0.48, 1.13, 0],
      [-0.12, o.armW * 0.55, 1.13, 0],
      [0.03, o.armW * 0.61, 1.08, 0],
      [0.095, 0, 1, 0]
    ], 8)
    : new THREE.BoxGeometry(o.armW, o.armL, o.armD).translate(0, -o.armL / 2, 0)
  const legGeo = animal
    ? animalLeg(o.legL, o.legR)
    : new RoundedBoxGeometry(o.legR * 2, o.legL, o.legR * 2.2, 1, 0.025).translate(0, -o.legL / 2, 0)
  for (const s of [-1, 1]) {
    const arm = new THREE.Group()
    arm.position.set(s * o.shoulderX, o.shoulderY, 0.02)
    hips.add(arm)
    add(arm, armGeo, mat)
    if (!animal) add(arm, new THREE.IcosahedronGeometry(o.paw, 0), o.handMat, 0, -o.armL - o.paw * 0.3, 0.01)
    const leg = new THREE.Group()
    leg.position.set(s * o.hipX, 0, 0.02)
    hips.add(leg)
    add(leg, legGeo, o.legMat || mat)
    if (!animal) {
      const shoe = new RoundedBoxGeometry(o.legR * 2.16, 0.105, o.legR * 2.9, 1, 0.035)
      add(leg, shoe, o.footMat, 0, -o.legL + 0.0525, 0.039)
    }
    if (s < 0) {
      A.armL = arm
      A.legL = leg
    } else {
      A.armR = arm
      A.legR = leg
    }
  }
}

/**
 * spec = { id, kind:'cat'|'mouse'|'human', face, coat, acc:[…], silhouette, scale, photo（画布：用户照片当脸）}
 */
export function buildActor(spec) {
  const id = String(spec.id || 'a')
  const kind = spec.kind === 'human' || spec.kind === 'mouse' ? spec.kind : 'cat'
  const seed = strHash(`${id}|${spec.face || ''}|${spec.coat || ''}`)
  const root = new THREE.Group()
  root.name = `actor:${id}`
  const spin = new THREE.Group()
  spin.position.y = SPIN_Y
  root.add(spin)
  const hips = new THREE.Group()
  spin.add(hips)
  const A = { id, kind, spec, root, spin, hips, holds: null, guitar: null, smoke: null, hipsY: 0 }
  if (kind === 'human') {
    A.hipsY = 1.05 - SPIN_Y
    hips.position.y = A.hipsY
    const shirt = std({ map: T.rep(T.twillTex(spec.shirt || '#1c1c1f'), 2, 2), flatShading: true })
    const pants = std({ map: T.rep(T.twillTex(spec.pants || '#222226'), 2, 3), flatShading: true })
    const skin = std({ color: '#d9a882', flatShading: true, roughness: 0.7 })
    const shoe = std({ color: '#0e0e0e', roughness: 0.5 })
    add(hips, new THREE.BoxGeometry(0.62, 0.82, 0.32), shirt, 0, 0.41, 0)
    A.neck = new THREE.Group()
    A.neck.position.set(0, 0.84, 0)
    hips.add(A.neck)
    A.head = new THREE.Group()
    A.neck.add(A.head)
    const neckGeo = new THREE.SphereGeometry(1, 10, 6).scale(0.105, 0.14, 0.105)
    add(A.neck, neckGeo, skin, 0, 0.027, 0)
    const face = faceTexture(manFaceCanvas(seed % 31), `man|${seed % 31}`)
    const hm = headMaterial(face, T.hairTex('#1e1612'), 0.4, 0.5, 0.44)
    A.headMesh = new THREE.Mesh(headGeometry(0.4, 0.5, 0.44, 0.12, 1), hm)
    A.headMesh.position.y = 0.34
    A.head.add(A.headMesh)
    limbs(A, hips, shirt, { shoulderX: 0.4, shoulderY: 0.76, armW: 0.16, armL: 0.72, armD: 0.18, paw: 0.08, handMat: skin, hipX: 0.16, legR: 0.1, legL: 1.0, legMat: pants, footMat: shoe })
  } else {
    A.hipsY = LEG - SPIN_Y
    hips.position.y = A.hipsY
    const coat = T.COATS[spec.coat] ? spec.coat : kind === 'mouse' ? 'mouse' : 'orange'
    const fur = T.furTex(coat, (seed % 997) + 1)
    const bodyM = std({ map: T.rep(fur, 2, 1.4), flatShading: true })
    const limbM = std({ map: fur, flatShading: true })
    A.body = add(hips, bodyGeometry(), bodyM)
    A.neck = new THREE.Group()
    A.neck.position.set(0, BODY_H - 0.03, 0)
    hips.add(A.neck)
    const neckGeo = new THREE.SphereGeometry(1, 10, 8).scale(0.227, 0.19, 0.194)
    add(A.neck, neckGeo, limbM, 0, -0.015, 0)
    A.head = new THREE.Group()
    A.neck.add(A.head)
    const faceKey = kind === 'mouse' ? 'mouse' : T.FACES[spec.face] ? spec.face : 'cry'
    const canvas = spec.photo || T.faceCanvas(faceKey, coat, (seed % 89) + 1)
    const face = faceTexture(canvas, spec.photo ? `photo|${spec.photoKey || id}` : `face|${faceKey}|${coat}|${(seed % 89) + 1}`)
    const hw = kind === 'mouse' ? 0.88 : HEAD.w
    A.headMesh = new THREE.Mesh(headGeometry(hw, HEAD.h, HEAD.d, HEAD.r), headMaterial(face, fur, hw, HEAD.h, HEAD.d))
    A.headMesh.position.y = HEAD.h / 2
    A.head.add(A.headMesh)
    if (kind === 'mouse') {
      const ear = mouseEarGeometry(T.coatOf(coat))
      const earM = std({ vertexColors: true, roughness: 0.8 })
      for (const s of [-1, 1]) {
        add(A.head, ear, earM, s * 0.365, HEAD.h + 0.014, 0.015, -0.08, s * 0.24, -s * 0.18)
      }
    } else if (spec.ears !== false) {
      const earM = std({ map: T.earCanvas(coat, (seed % 13) + 1), roughness: 0.8 })
      const ear = catEarGeometry()
      for (const s of [-1, 1]) add(A.head, ear, [earM, limbM], s * 0.295, HEAD.h - 0.16, 0.035, -0.1, s * 0.23, -s * 0.33)
    }
    limbs(A, hips, limbM, { shoulderX: 0.326, shoulderY: BODY_H * 0.8, armW: 0.17, armL: 0.5, paw: 0.11, hipX: 0.19, legR: 0.11, legL: LEG })
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.15, -0.3), new THREE.Vector3(0.12, 0.08, -0.55), new THREE.Vector3(0.28, 0.32, -0.7), new THREE.Vector3(0.22, 0.72, -0.74)])
    A.tail = add(hips, new THREE.TubeGeometry(curve, 8, kind === 'mouse' ? 0.025 : 0.055, 5), kind === 'mouse' ? std({ color: '#e7a3b0' }) : limbM)
  }
  A.shadow = blobShadow()
  root.add(A.shadow)
  // 配件按猫的方块头尺寸摆：普通人只戴墨镜 / 话筒这类不挑头型的
  for (const item of Array.isArray(spec.acc) ? spec.acc : []) if (kind !== 'human' || item === 'mic') applyAcc(A, item)
  if (spec.silhouette) {
    const b = BLACK()
    root.traverse((m) => {
      if (m.isMesh && m !== A.shadow) m.material = Array.isArray(m.material) ? m.material.map(() => b) : b
    })
  }
  const sc = Number(spec.scale) > 0 ? Number(spec.scale) : 1
  root.scale.setScalar(sc)
  A.scale = sc
  return A
}

// ── 动作（按节拍）───────────────────────────────────────────────────

export const ACTS = ['idle', 'dance', 'sway', 'nod', 'headbang', 'guitar', 'drum', 'sing', 'walk', 'run', 'wave', 'point', 'handsUp', 'jump', 'shuffle', 'clap', 'float', 'tumble', 'turn', 'sit', 'drive', 'hold']
const HOLD_OK = new Set(['idle', 'sway', 'dance', 'walk', 'nod', 'turn', 'hold', 'shuffle'])

/**
 * B = 节拍 { pos：连续拍位置（第几拍 + 拍内进度）, phase：拍内 0..1, pulse：踩点那一下 1 → 0 }
 * L = { t：这一镜里的秒, dur：这一镜多长 }
 */
export function poseActor(A, t, B, act, L) {
  const { spin, hips, neck, head, armL, armR, legL, legR } = A
  const hy = A.hipsY
  spin.position.set(0, SPIN_Y, 0)
  spin.rotation.set(0, 0, 0)
  hips.position.set(0, hy, 0)
  hips.rotation.set(0, 0, 0)
  neck.rotation.set(0, 0, 0)
  head.rotation.set(0, 0, 0)
  armL.rotation.set(0, 0, -0.16)
  armR.rotation.set(0, 0, 0.16)
  legL.rotation.set(0, 0, 0)
  legR.rotation.set(0, 0, 0)
  const ph = B.pos + (A.kind === 'human' ? 0.08 : 0)
  const p = B.phase
  const pulse = B.pulse
  const sw = Math.sin(ph * Math.PI)
  const lt = L ? L.t : t
  const breath = Math.sin(t * 2.1 + (strHash(A.id) % 10)) * 0.012
  hips.position.y += breath
  if (A.guitar) A.guitar.visible = act === 'guitar' || !A.spec.guitarOnlyWhenPlaying
  switch (act) {
    case 'dance': {
      const left = Math.max(0, sw)
      const right = Math.max(0, -sw)
      hips.rotation.z = 0.12 * sw
      hips.position.x = 0.17 * sw
      hips.position.y += 0.12 * Math.abs(sw) - 0.035 * pulse
      spin.rotation.y = 0.24 * sw
      armL.rotation.z = -(0.25 + 1.5 * Math.max(0, sw))
      armL.rotation.x = -0.3 * Math.max(0, sw)
      armR.rotation.z = 0.25 + 1.5 * Math.max(0, -sw)
      armR.rotation.x = -0.3 * Math.max(0, -sw)
      neck.rotation.x = 0.12 * pulse
      neck.rotation.z = -0.12 * sw
      legL.rotation.set(-0.62 * left, 0, -0.12 - 0.35 * left)
      legR.rotation.set(-0.62 * right, 0, 0.12 + 0.35 * right)
      break
    }
    case 'sway': {
      const s = Math.sin(ph * Math.PI * 0.5)
      hips.rotation.z = 0.07 * s
      hips.position.x = 0.06 * s
      spin.rotation.y = 0.12 * s
      neck.rotation.z = -0.1 * s
      neck.rotation.x = 0.04 * pulse
      armL.rotation.z = -0.22 - 0.14 * s
      armR.rotation.z = 0.22 - 0.14 * s
      break
    }
    case 'nod': {
      neck.rotation.x = 0.26 * pulse - 0.03
      hips.position.y -= 0.04 * pulse
      hips.rotation.z = 0.03 * sw
      break
    }
    case 'headbang': {
      const k = Math.pow(pulse, 0.7)
      neck.rotation.x = -0.28 + 0.8 * k
      hips.rotation.x = 0.16 * k
      hips.position.y -= 0.08 * k
      armL.rotation.set(-0.5, 0, -0.35)
      armR.rotation.set(-0.5, 0, 0.35)
      legL.rotation.z = -0.14
      legR.rotation.z = 0.14
      break
    }
    case 'guitar': {
      if (!A.guitar) ACC.guitar(A, {})
      armL.rotation.set(-1.15, 0, 0.6)
      armR.rotation.set(-0.75 + 0.28 * Math.sin(ph * Math.PI * 4), 0, -0.38)
      hips.position.y -= 0.06 * pulse
      neck.rotation.x = 0.16 * pulse
      neck.rotation.z = 0.05 * sw
      legL.rotation.z = -0.18
      legR.rotation.z = 0.18
      A.guitar.rotation.z = -1.05 + 0.05 * pulse
      break
    }
    case 'drum': {
      const even = Math.floor(ph) % 2 === 0
      armL.rotation.set(-0.95 - (even ? 0.45 * pulse : 0), 0, 0.15)
      armR.rotation.set(-0.95 - (even ? 0 : 0.45 * pulse), 0, -0.15)
      neck.rotation.x = 0.18 * pulse
      hips.position.y -= 0.12
      legL.rotation.x = -0.9
      legR.rotation.x = -0.9
      break
    }
    case 'sing': {
      if (!A.mic) ACC.mic(A)
      armR.rotation.set(-1.95, 0, 0.42)
      armL.rotation.set(-0.2, 0, -(0.55 + 0.45 * Math.max(0, sw)))
      neck.rotation.x = -0.14 * pulse
      hips.rotation.z = 0.06 * sw
      hips.position.x = 0.04 * sw
      break
    }
    case 'walk':
    case 'run': {
      const run = act === 'run'
      const cyc = lt / (run ? 0.53 : 0.9) + (strHash(A.id) % 5) * 0.2
      const a = Math.sin(cyc * Math.PI * 2)
      const amp = run ? 0.95 : 0.55
      legL.rotation.x = -amp * a
      legR.rotation.x = amp * a
      armL.rotation.x = amp * 0.85 * a
      armR.rotation.x = -amp * 0.85 * a
      armL.rotation.z = -0.2
      armR.rotation.z = 0.2
      hips.position.y += (run ? 0.12 : 0.05) * Math.abs(Math.sin(cyc * Math.PI * 2))
      hips.rotation.x = run ? 0.18 : 0.03
      hips.rotation.y = 0.08 * a
      neck.rotation.x = run ? -0.12 : 0.02
      break
    }
    case 'wave': {
      armR.rotation.set(0, 0, 2.35 + 0.38 * Math.sin(ph * Math.PI * 2))
      armL.rotation.z = -0.25
      hips.rotation.z = 0.05 * sw
      neck.rotation.z = -0.08 * sw
      break
    }
    case 'point': {
      armR.rotation.set(-0.25, 0, 2.85)
      armL.rotation.set(-0.2, 0, -0.75)
      hips.position.y -= 0.07 * pulse
      hips.rotation.z = 0.06 * sw
      neck.rotation.x = -0.15 + 0.1 * pulse
      break
    }
    case 'handsUp': {
      armL.rotation.z = -2.55 - 0.22 * sw
      armR.rotation.z = 2.55 - 0.22 * sw
      hips.rotation.z = 0.08 * sw
      hips.position.x = 0.05 * sw
      hips.position.y -= 0.05 * pulse
      neck.rotation.z = -0.08 * sw
      break
    }
    case 'jump': {
      const h = Math.sin(Math.PI * p)
      spin.position.y = SPIN_Y + 0.32 * h
      armL.rotation.z = -(0.4 + 1.6 * h)
      armR.rotation.z = 0.4 + 1.6 * h
      legL.rotation.x = -0.4 * h
      legR.rotation.x = -0.4 * h
      neck.rotation.x = -0.1 * h
      break
    }
    case 'shuffle': {
      const s = K.smooth((Math.sin(ph * Math.PI) + 1) / 2) * 2 - 1
      hips.position.x = 0.16 * s
      legL.rotation.z = -0.2 * Math.max(0, s)
      legR.rotation.z = 0.2 * Math.max(0, -s)
      armL.rotation.z = -0.4 - 0.3 * Math.max(0, s)
      armR.rotation.z = 0.4 + 0.3 * Math.max(0, -s)
      hips.position.y -= 0.05 * pulse
      neck.rotation.z = -0.1 * s
      break
    }
    case 'clap': {
      armL.rotation.set(-1.25, 0, 0.3 + 0.35 * pulse)
      armR.rotation.set(-1.25, 0, -(0.3 + 0.35 * pulse))
      neck.rotation.x = 0.1 * pulse
      hips.position.y -= 0.04 * pulse
      break
    }
    case 'float': {
      spin.rotation.set(0.3 * Math.sin(t * 0.6), t * 0.35, 0.25 * Math.sin(t * 0.5))
      spin.position.y = SPIN_Y + 0.15 * Math.sin(t * 0.9)
      armL.rotation.z = -1.25 + 0.3 * Math.sin(t * 1.3)
      armR.rotation.z = 1.25 - 0.3 * Math.sin(t * 1.1)
      legL.rotation.x = 0.3 * Math.sin(t)
      legR.rotation.x = -0.3 * Math.sin(t)
      break
    }
    case 'tumble': {
      spin.rotation.set(Math.PI + 0.35 * Math.sin(t * 0.8), t * 1.6, 0.2 * Math.sin(t * 0.7))
      armL.rotation.z = -1.4
      armR.rotation.z = 1.4
      legL.rotation.z = -0.3
      legR.rotation.z = 0.3
      break
    }
    case 'turn': {
      const d = L ? L.dur : 3
      const k = K.smooth(K.seg(lt, d * 0.35, d * 0.5)) - K.smooth(K.seg(lt, d * 0.78, d * 0.92))
      head.rotation.y = 1.7 * k
      hips.rotation.z = 0.05 * sw
      neck.rotation.x = 0.1 * pulse
      break
    }
    case 'sit':
    case 'drive': {
      legL.rotation.x = -1.45
      legR.rotation.x = -1.45
      if (act === 'drive') {
        armL.rotation.set(-1.2, 0, 0.25 + 0.08 * Math.sin(t * 1.3))
        armR.rotation.set(-1.2, 0, -0.25 + 0.08 * Math.sin(t * 1.3))
      } else {
        armL.rotation.z = -0.3 - 0.9 * Math.max(0, sw)
        armR.rotation.z = 0.3 + 0.9 * Math.max(0, -sw)
      }
      neck.rotation.x = 0.12 * pulse
      neck.rotation.z = -0.06 * sw
      break
    }
    default: {
      neck.rotation.y = 0.15 * Math.sin(t * 0.7)
      neck.rotation.x = 0.04 * pulse
    }
  }
  if (A.holds === 'roses' && HOLD_OK.has(act)) {
    armL.rotation.set(-0.95, 0, 0.6)
    armR.rotation.set(-0.95, 0, -0.6)
  }
  if (A.smoke) {
    for (const s of A.smoke) {
      const k = (t * 0.45 + s.k) % 1
      s.m.position.set(s.base.x + k * 0.1, k * 0.55, Math.sin(k * 6 + s.k * 9) * 0.04)
      s.m.scale.setScalar(0.4 + k * 1.4)
      s.m.material.opacity = 0.55 * (1 - k) * K.seg(k, 0, 0.15)
    }
  }
  A.shadow.visible = act !== 'float' && act !== 'tumble' && act !== 'jump'
}

/** 这个动作要的道具（弹吉他没带吉他、唱歌没拿话筒）先补上；剪影角色补上的道具也是黑的 */
export function ensureProps(A, act) {
  let added = false
  if (act === 'guitar' && !A.guitar) {
    ACC.guitar(A, {})
    added = true
  }
  if (act === 'sing' && !A.mic) {
    ACC.mic(A)
    added = true
  }
  if (added && A.spec.silhouette) {
    const b = BLACK()
    A.root.traverse((m) => {
      if (m.isMesh && m !== A.shadow) m.material = Array.isArray(m.material) ? m.material.map(() => b) : b
    })
  }
}
