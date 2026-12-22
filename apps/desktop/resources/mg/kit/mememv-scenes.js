/**
 * 音乐场景 表情包 MV（mememv.js）的场景：全是 low poly 几何 + 贴图（程序画的 / resources/mg/textures 的 CC0 照片），
 * 每个场景自带灯光、雾、天空、默认调色和站位。
 * 场景表见 SCENES（key、中文名、默认调色）；buildEnv(key, variant, ctx) 搭一个，update(t, beat, camera) 每帧让火、水、灯动起来。
 */
import * as THREE from 'three'
import * as K from './intro3d-kit.js'
import * as T from './mememv-tex.js'

const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.9, metalness: 0 }, o))
const basic = (o) => new THREE.MeshBasicMaterial(o)
function put(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat)
  m.position.set(x, y, z)
  m.rotation.set(rx, ry, rz)
  parent.add(m)
  return m
}

// ── 通用零件 ───────────────────────────────────────────────────────

function newEnv(key, o) {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(o.bg || '#000000')
  if (o.fog) scene.fog = new THREE.Fog(o.fog, o.near ?? 10, o.far ?? 80)
  const hemi = new THREE.HemisphereLight(o.sky || '#8899aa', o.groundCol || '#332211', o.hemi ?? 0.8)
  scene.add(hemi)
  let sun = null
  if (o.sun) {
    sun = new THREE.DirectionalLight(o.sun, o.sunI ?? 1.5)
    sun.position.set(...(o.sunPos || [4, 8, 6]))
    scene.add(sun)
  }
  const fill = new THREE.DirectionalLight(o.fillCol || '#ffffff', o.fill ?? 0.35)
  fill.position.set(0, 2, 10)
  scene.add(fill)
  const slot = new THREE.Group()
  const props = new THREE.Group()
  scene.add(slot, props)
  return {
    key,
    scene,
    slot,
    props,
    hemi,
    sun,
    fillLight: fill,
    grade: o.grade || 'natural',
    bloom: o.bloom ?? 0.55,
    spots: o.spots || [[0, 0], [-1.35, 0.25], [1.35, 0.25], [-2.6, -0.5], [2.6, -0.5], [0, -1.6]],
    frame: o.frame || {},
    weather: o.weather || null,
    updaters: [],
    update(t, B, cam) {
      for (const u of this.updaters) u(t, B, cam)
    }
  }
}

/** 天空球（竖向渐变，0 = 顶） */
function skyDome(env, stops, r = 300) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 12), basic({ map: T.gradTex(stops), side: THREE.BackSide, fog: false, depthWrite: false }))
  m.renderOrder = -10
  env.scene.add(m)
  return m
}
/** 地面：贴图平铺 */
function ground(env, mat, size = 200, y = 0) {
  const m = put(env.scene, new THREE.PlaneGeometry(size, size), mat, 0, y, 0, -Math.PI / 2)
  return m
}
/** 起伏的 low poly 地形（中间一块是平的，给角色站） */
function terrain(env, mat, o = {}) {
  const size = o.size || 160
  const seg = o.seg || 48
  const geo = new THREE.PlaneGeometry(size, size, seg, seg)
  geo.rotateX(-Math.PI / 2)
  const p = geo.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const z = p.getZ(i)
    const d = Math.sqrt(x * x + z * z)
    const flat = K.smooth(K.seg(d, o.flat || 7, (o.flat || 7) + 10))
    const n = T.fbm(x * 0.05 + 10, z * 0.05 + 10, o.seed || 3, 3)
    p.setY(i, (n - 0.45) * (o.amp ?? 2) * flat + (o.rise ? K.seg(-z, 25, size / 2) * o.rise : 0))
  }
  geo.computeVertexNormals()
  mat.flatShading = true
  const m = put(env.scene, geo, mat)
  const fl = o.flat || 7
  m.userData.heightAt = (x, z) => {
    const d = Math.sqrt(x * x + z * z)
    return (T.fbm(x * 0.05 + 10, z * 0.05 + 10, o.seed || 3, 3) - 0.45) * (o.amp ?? 2) * K.smooth(K.seg(d, fl, fl + 10)) + (o.rise ? K.seg(-z, 25, size / 2) * o.rise : 0)
  }
  return m
}
/** 发光贴片（加法混合，染色） */
function glow(parent, color, size, x, y, z, opacity = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glowTex(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }))
  s.scale.set(size, size, 1)
  s.position.set(x, y, z)
  parent.add(s)
  return s
}
/** low poly 树：round 圆冠 / pine 松树 / dead 枯枝；sil 剪影色 */
function tree(parent, x, z, o = {}) {
  const g = new THREE.Group()
  g.position.set(x, 0, z)
  const h = o.h || 4
  const r = K.rng(Math.round(x * 13 + z * 7 + 99))
  const trunkM = o.sil ? std({ color: o.sil }) : std({ map: T.fileTex('darkwood', [1, 2], o.trunk || '#6a5040'), flatShading: true })
  const leafM = o.sil ? std({ color: o.sil, flatShading: true }) : std({ map: T.grassTex(o.leaf || '#3c6e2c', 5), color: o.leafTint || '#ffffff', flatShading: true })
  put(g, new THREE.CylinderGeometry(h * 0.04, h * 0.06, h * 0.55, 5), trunkM, 0, h * 0.27, 0)
  if (o.kind === 'pine') {
    for (let i = 0; i < 3; i++) put(g, new THREE.ConeGeometry(h * (0.3 - i * 0.07), h * 0.42, 6), leafM, 0, h * (0.45 + i * 0.2), 0, 0, r() * 3, 0)
  } else if (o.kind === 'dead') {
    for (let i = 0; i < 5; i++) {
      const b = put(g, new THREE.CylinderGeometry(h * 0.01, h * 0.025, h * 0.4, 4), trunkM, 0, h * (0.45 + i * 0.07), 0)
      b.rotation.set((r() - 0.5) * 1.6, r() * 6, (r() - 0.5) * 1.6)
      b.translateY(h * 0.18)
    }
  } else {
    const n = 2 + Math.floor(r() * 2)
    for (let i = 0; i < n; i++) {
      const c = put(g, new THREE.IcosahedronGeometry(h * (0.24 + r() * 0.1), 0), leafM, (r() - 0.5) * h * 0.3, h * (0.62 + r() * 0.18), (r() - 0.5) * h * 0.3, r(), r(), r())
      c.scale.y = 0.85
    }
  }
  parent.add(g)
  return g
}
/** 路灯：杆 + 灯头 + 光晕（+ 点光源） */
function lamp(env, x, z, o = {}) {
  const h = o.h || 4.2
  const g = new THREE.Group()
  g.position.set(x, 0, z)
  const metalM = std({ color: o.pole || '#1b1d20', roughness: 0.5, metalness: 0.6 })
  put(g, new THREE.CylinderGeometry(0.06, 0.09, h, 6), metalM, 0, h / 2, 0)
  if (o.arm) put(g, new THREE.BoxGeometry(0.9, 0.06, 0.06), metalM, 0.45 * o.arm, h - 0.05, 0)
  const lx = o.arm ? 0.9 * o.arm : 0
  put(g, new THREE.CylinderGeometry(0.12, 0.22, 0.32, 6), metalM, lx, h - 0.15, 0)
  put(g, new THREE.SphereGeometry(0.13, 8, 6), basic({ color: o.color || '#ffd890' }), lx, h - 0.3, 0)
  glow(g, o.color || '#ffcf70', o.glow || 2.4, lx, h - 0.3, 0, o.glowA ?? 0.85)
  if (o.light !== false) {
    const L = new THREE.PointLight(o.color || '#ffc870', o.intensity ?? 12, o.dist ?? 14, 1.6)
    L.position.set(lx, h - 0.4, 0)
    g.add(L)
  }
  env.scene.add(g)
  return g
}

/** 一片火焰（billboard 序列帧，加法混合）：list = [[x, z, 高, 宽], …] */
function flames(env, list, o = {}) {
  const atlas = T.flameAtlas(o.seed || 1)
  const geo = new THREE.PlaneGeometry(1, 1)
  geo.translate(0, 0.5, 0)
  const items = []
  const base = new THREE.ShaderMaterial({
    uniforms: { map: { value: atlas.tex }, frame: { value: 0 }, frames: { value: atlas.frames }, opacity: { value: 1 }, tint: { value: new THREE.Color(o.tint || '#ffffff') } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader:
      'uniform sampler2D map; uniform float frame, frames, opacity; uniform vec3 tint; varying vec2 vUv;' +
      'void main(){ vec4 c = texture2D(map, vec2((floor(frame) + clamp(vUv.x, 0.01, 0.99)) / frames, vUv.y)); gl_FragColor = vec4(c.rgb * tint * opacity, c.a * opacity); }',
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  })
  list.forEach(([x, z, h, w], i) => {
    const m = new THREE.Mesh(geo, base.clone())
    m.position.set(x, o.y || 0, z)
    m.scale.set(w || h * 0.55, h, 1)
    m.renderOrder = 2
    env.scene.add(m)
    items.push({ m, ph: K.hash(i, 3) * 8, sp: 9 + K.hash(i, 5) * 6, h, w: w || h * 0.55 })
  })
  env.updaters.push((t, B, cam) => {
    for (const it of items) {
      it.m.material.uniforms.frame.value = Math.floor(t * it.sp + it.ph) % atlas.frames
      const k = 0.85 + 0.25 * K.noise1(t * 3 + it.ph, 7)
      it.m.scale.set(it.w * (0.9 + 0.2 * K.noise1(t * 2.2 + it.ph, 3)), it.h * k, 1)
      if (cam) it.m.rotation.y = Math.atan2(cam.position.x - it.m.position.x, cam.position.z - it.m.position.z)
    }
  })
  return items
}

/** 粒子（每帧按时间算位置）：kind = ember 火星往上飘 / firefly 萤火虫 / flake 漂浮碎片 */
function particles(env, kind, n, box, o = {}) {
  const pos = new Float32Array(n * 3)
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const mat = new THREE.PointsMaterial({ color: o.color || '#ffb050', size: o.size || 0.12, map: T.glowTex(), transparent: true, depthWrite: false, blending: o.normal ? THREE.NormalBlending : THREE.AdditiveBlending, opacity: o.opacity ?? 1 })
  const pts = new THREE.Points(geo, mat)
  pts.frustumCulled = false
  env.scene.add(pts)
  const seeds = Array.from({ length: n }, (_, i) => [K.hash(i, 1), K.hash(i, 2), K.hash(i, 3), K.hash(i, 4)])
  const [x0, y0, z0, x1, y1, z1] = box
  env.updaters.push((t) => {
    for (let i = 0; i < n; i++) {
      const [a, b, c, d] = seeds[i]
      let x = x0 + a * (x1 - x0)
      let y = y0 + b * (y1 - y0)
      let z = z0 + c * (z1 - z0)
      if (kind === 'ember') {
        y = y0 + (((b * (y1 - y0) + t * (0.8 + d * 1.4)) % (y1 - y0)) + (y1 - y0)) % (y1 - y0)
        x += Math.sin(t * (0.7 + d) + a * 9) * 0.4
      } else if (kind === 'firefly') {
        x += Math.sin(t * (0.4 + d * 0.5) + a * 20) * 0.8
        y += Math.sin(t * (0.5 + c * 0.4) + b * 20) * 0.4
        z += Math.cos(t * (0.3 + a * 0.4) + c * 20) * 0.8
      } else {
        y = y1 - ((((1 - b) * (y1 - y0) + t * (0.15 + d * 0.3)) % (y1 - y0)) + (y1 - y0)) % (y1 - y0)
        x += Math.sin(t * 0.5 + a * 12) * 0.6
      }
      pos[i * 3] = x
      pos[i * 3 + 1] = y
      pos[i * 3 + 2] = z
    }
    geo.attributes.position.needsUpdate = true
    if (kind === 'firefly') mat.opacity = 0.75 + 0.25 * Math.sin(t * 3)
  })
  return pts
}

/** 星空（球面上的点） */
function stars(env, n = 900, r = 250, size = 2) {
  const pos = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    const u = K.hash(i, 11)
    const v = K.hash(i, 12)
    const th = u * Math.PI * 2
    const ph = Math.acos(1 - v * 1.15)
    pos[i * 3] = Math.sin(ph) * Math.cos(th) * r
    pos[i * 3 + 1] = Math.cos(ph) * r
    pos[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * r
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const p = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#ffffff', size, sizeAttenuation: false, transparent: true, opacity: 0.85, fog: false, depthWrite: false }))
  env.scene.add(p)
  return p
}

// ── 道具：车 ───────────────────────────────────────────────────────

function paint(color, rough = 0.32) {
  return std({ map: T.grimeTex(11, color, 0.12), roughness: rough, metalness: 0.35, envMapIntensity: 1.2 })
}
/** 侧面轮廓挤出成车身（轮廓在 z-y 平面，pts = [[z, y], …]，挤出宽度 w 沿 x） */
function profileBody(pts, w, mat, bevel = 0.06) {
  const sh = new THREE.Shape()
  pts.forEach(([z, y], i) => (i ? sh.lineTo(z, y) : sh.moveTo(z, y)))
  const geo = new THREE.ExtrudeGeometry(sh, { depth: w - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 4 })
  geo.translate(0, 0, -(w - bevel * 2) / 2)
  geo.rotateY(-Math.PI / 2)
  return new THREE.Mesh(geo, mat)
}
function wheels(g, xs, zs, r = 0.36) {
  const tire = std({ map: T.tireTex(), roughness: 0.85 })
  const rim = std({ color: '#c9c9cc', roughness: 0.3, metalness: 0.8 })
  for (const x of xs) for (const z of zs) {
    put(g, new THREE.CylinderGeometry(r, r, 0.26, 10), tire, x, r, z, 0, 0, Math.PI / 2)
    put(g, new THREE.CylinderGeometry(r * 0.55, r * 0.55, 0.27, 8), rim, x, r, z, 0, 0, Math.PI / 2)
  }
}
/** 车：convertible 红色敞篷跑车 / police 警车 / sedan 轿车 / truck 卡车；车头朝 +z */
export function buildCar(type = 'convertible', color) {
  const g = new THREE.Group()
  const glass = new THREE.MeshStandardMaterial({ color: '#203040', roughness: 0.05, metalness: 0.6, transparent: true, opacity: 0.55 })
  const dark = std({ color: '#141416', roughness: 0.6 })
  const head = basic({ color: '#fff6dc' })
  const tail = basic({ color: '#ff2a2a' })
  if (type === 'truck') {
    const cab = paint(color || '#d8d8dc')
    const box = std({ map: T.grimeTex(5, '#b8b4ac', 0.3), roughness: 0.8 })
    put(g, new THREE.BoxGeometry(2.3, 1.9, 1.8), cab, 0, 1.45, 3.1)
    put(g, new THREE.BoxGeometry(2.1, 0.8, 0.05), glass, 0, 1.95, 4.02, -0.1)
    put(g, new THREE.BoxGeometry(2.5, 2.6, 6), box, 0, 1.9, -0.9)
    wheels(g, [-1.1, 1.1], [3.2, 0.2, -2.6], 0.5)
    for (const s of [-0.8, 0.8]) put(g, new THREE.BoxGeometry(0.3, 0.18, 0.05), head, s, 0.9, 4.02)
    return g
  }
  const body = paint(color || (type === 'police' ? '#f2f2f2' : type === 'sedan' ? '#e8e6e0' : '#c8101a'))
  const low = [[-2.15, 0.3], [-2.2, 0.75], [-1.3, 0.92], [1.6, 0.9], [2.2, 0.72], [2.2, 0.3]]
  const m = profileBody(low, 1.9, body)
  g.add(m)
  wheels(g, [-0.88, 0.88], [1.35, -1.4])
  for (const s of [-0.6, 0.6]) {
    put(g, new THREE.BoxGeometry(0.34, 0.14, 0.06), head, s, 0.68, 2.27)
    put(g, new THREE.BoxGeometry(0.34, 0.12, 0.06), tail, s, 0.7, -2.27)
  }
  put(g, new THREE.BoxGeometry(0.9, 0.18, 0.05), dark, 0, 0.5, 2.27)
  g.userData.seats = [[-0.45, -0.1], [0.45, -0.1]]
  if (type === 'convertible') {
    put(g, new THREE.BoxGeometry(1.7, 0.5, 0.05), glass, 0, 1.15, 0.6, -0.45)
    const seat = std({ map: T.fileTex('leather', [1, 1], '#3a2a22'), roughness: 0.6 })
    for (const [x] of g.userData.seats) put(g, new THREE.BoxGeometry(0.6, 0.7, 0.18), seat, x, 1.0, -0.6, -0.1)
    put(g, new THREE.TorusGeometry(0.17, 0.03, 5, 12), dark, -0.45, 1.08, 0.25, -0.9)
    g.userData.seatY = 0.42
  } else {
    // 车厢（收窄的上半截）
    const cabin = profileBody([[-1.25, 0.9], [-0.85, 1.55], [0.75, 1.55], [1.3, 0.9]], 1.7, type === 'police' ? std({ color: '#f4f4f4', roughness: 0.3, metalness: 0.3 }) : body, 0.05)
    g.add(cabin)
    for (const s of [-1, 1]) put(g, new THREE.PlaneGeometry(1.75, 0.5), glass, s * 0.87, 1.24, -0.05, 0, (s * Math.PI) / 2)
    put(g, new THREE.PlaneGeometry(1.5, 0.6), glass, 0, 1.24, 1.05, -0.65)
    if (type === 'police') {
      const door = std({ color: '#121214', roughness: 0.4, metalness: 0.3 })
      for (const s of [-1, 1]) put(g, new THREE.BoxGeometry(0.02, 0.42, 2.0), door, s * 0.97, 0.62, 0.0)
      g.userData.bar = []
      for (const [x, c] of [[-0.3, '#ff2030'], [0.3, '#2060ff']]) {
        const mm = basic({ color: c })
        g.userData.bar.push({ m: put(g, new THREE.BoxGeometry(0.5, 0.14, 0.25), mm, x, 1.65, 0), c: new THREE.Color(c), s: glow(g, c, 1.6, x, 1.7, 0, 0.9) })
      }
    }
    g.userData.seatY = 0.45
  }
  return g
}

/** 架子鼓（底鼓、军鼓、通鼓、两片镲） */
export function buildDrums() {
  const g = new THREE.Group()
  const shell = std({ map: T.grimeTex(3, '#a8121a', 0.15), roughness: 0.35, metalness: 0.2 })
  const headC = T.memo('drumhead', () => {
    const c = T.mk(256, 256)
    const x = c.getContext('2d')
    x.fillStyle = '#f2efe6'
    x.beginPath()
    x.arc(128, 128, 126, 0, Math.PI * 2)
    x.fill()
    x.fillStyle = '#1a1a1a'
    x.font = '400 64px "MV Bebas","Anton",sans-serif'
    x.textAlign = 'center'
    x.fillText('MEOW', 128, 150)
    return T.toTex(c)
  })
  const skin = std({ map: headC, roughness: 0.7 })
  const chrome = std({ color: '#d0d0d4', roughness: 0.25, metalness: 0.9 })
  const brass = std({ color: '#d6b04a', roughness: 0.25, metalness: 0.9 })
  put(g, new THREE.CylinderGeometry(0.5, 0.5, 0.42, 14), shell, 0, 0.5, 0, Math.PI / 2)
  put(g, new THREE.CircleGeometry(0.49, 14), skin, 0, 0.5, 0.215)
  put(g, new THREE.CylinderGeometry(0.24, 0.24, 0.18, 12), shell, -0.55, 0.78, 0.25, 0.25)
  put(g, new THREE.CylinderGeometry(0.2, 0.2, 0.2, 12), shell, 0.2, 1.08, 0.05, 0.4)
  put(g, new THREE.CylinderGeometry(0.2, 0.2, 0.2, 12), shell, -0.25, 1.08, 0.05, 0.4)
  for (const [x, h] of [[-0.95, 1.5], [0.85, 1.6]]) {
    put(g, new THREE.CylinderGeometry(0.015, 0.015, h, 5), chrome, x, h / 2, -0.1)
    put(g, new THREE.CylinderGeometry(0.38, 0.38, 0.015, 16), brass, x, h, -0.1, 0.15)
  }
  return g
}

/** 游艇（白色船身 + 两层船舱） */
function buildYacht() {
  const g = new THREE.Group()
  const hull = std({ map: T.grimeTex(9, '#f2f2f0', 0.1), roughness: 0.35, metalness: 0.1 })
  const win = std({ color: '#141a22', roughness: 0.1, metalness: 0.5, emissive: '#2a3a55', emissiveIntensity: 0.4 })
  const deck = std({ map: T.plankTex('#a07850', 4, 10), roughness: 0.8 })
  const m = profileBody([[-6, 0], [-6, 1.6], [5.5, 1.6], [7.5, 2.0], [5, 0]], 4, hull, 0.1)
  g.add(m)
  put(g, new THREE.BoxGeometry(3.6, 0.05, 11), deck, 0, 1.72, -0.3)
  put(g, new THREE.BoxGeometry(3, 1.3, 5), hull, 0, 2.4, -1.5)
  put(g, new THREE.BoxGeometry(3.05, 0.5, 4.6), win, 0, 2.5, -1.5)
  put(g, new THREE.BoxGeometry(2.4, 0.9, 3), hull, 0, 3.5, -2)
  put(g, new THREE.BoxGeometry(2.45, 0.35, 2.6), win, 0, 3.55, -2)
  put(g, new THREE.CylinderGeometry(0.04, 0.04, 2, 5), hull, 0, 4.9, -2.5)
  return g
}

/** 拱门（矩形墙挖一个半圆顶门洞） */
function archGeo(w, h, holeW, holeH, d) {
  const sh = new THREE.Shape()
  sh.moveTo(-w / 2, 0)
  sh.lineTo(w / 2, 0)
  sh.lineTo(w / 2, h)
  sh.lineTo(-w / 2, h)
  sh.lineTo(-w / 2, 0)
  const hole = new THREE.Path()
  const r = holeW / 2
  hole.moveTo(-r, 0)
  hole.lineTo(-r, holeH - r)
  hole.absarc(0, holeH - r, r, Math.PI, 0, true)
  hole.lineTo(r, 0)
  hole.lineTo(-r, 0)
  sh.holes.push(hole)
  const geo = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 8 })
  geo.translate(0, 0, -d / 2)
  // 挤出的 UV 是世界尺寸：缩到大约 1 单位一格
  const uv = geo.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.25, uv.getY(i) * 0.25)
  return geo
}

/** 幕布（竖向褶皱） */
function curtain(env, w, h, x, y, z, color = '#9c0f1a', ry = 0) {
  const geo = new THREE.PlaneGeometry(w, h, Math.round(w * 4), 1)
  const p = geo.attributes.position
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 3.2) * 0.18)
  geo.computeVertexNormals()
  return put(env.scene, geo, std({ map: T.rep(T.velvetTex(color), w / 4, 1), roughness: 0.75, side: THREE.DoubleSide }), x, y, z, 0, ry, 0)
}
/** 舞台光柱（加法混合的圆锥） */
function beam(env, x, y, z, color = '#ffffff', len = 10, r1 = 2.4, tiltX = 0, tiltZ = 0, opacity = 0.35) {
  const geo = new THREE.CylinderGeometry(0.25, r1, len, 18, 1, true)
  geo.translate(0, -len / 2, 0)
  const m = put(env.scene, geo, basic({ map: T.gradTex([[0, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)']]), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), x, y, z, tiltX, 0, tiltZ)
  m.renderOrder = 3
  return m
}
/** 石头（十二面体抖一抖） */
function rock(parent, r, x, y, z, mat, seed = 1) {
  const geo = new THREE.DodecahedronGeometry(r, 0)
  const p = geo.attributes.position
  for (let i = 0; i < p.count; i++) {
    const k = 0.75 + K.hash(Math.round(p.getX(i) * 100), Math.round(p.getY(i) * 100) + seed, Math.round(p.getZ(i) * 100)) * 0.5
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.8, p.getZ(i) * k)
  }
  geo.computeVertexNormals()
  return put(parent, geo, mat, x, y, z, seed, seed * 2, 0)
}
/** 一串彩灯 / 彩旗（两点之间下垂的弧） */
function catenary(a, b, sag, n) {
  const out = []
  for (let i = 0; i <= n; i++) {
    const k = i / n
    out.push(new THREE.Vector3(K.lerp(a[0], b[0], k), K.lerp(a[1], b[1], k) - Math.sin(k * Math.PI) * sag, K.lerp(a[2], b[2], k)))
  }
  return out
}
function stringLights(env, a, b, sag = 0.8, n = 16, colors = ['#ffd27a', '#ff6a8a', '#7ad0ff', '#9aff7a']) {
  const pts = catenary(a, b, sag, n)
  const wire = new THREE.BufferGeometry().setFromPoints(pts)
  env.scene.add(new THREE.Line(wire, new THREE.LineBasicMaterial({ color: '#202020' })))
  pts.forEach((p, i) => {
    const c = colors[i % colors.length]
    put(env.scene, new THREE.SphereGeometry(0.06, 6, 4), basic({ color: c }), p.x, p.y - 0.08, p.z)
    glow(env.scene, c, 0.7, p.x, p.y - 0.08, p.z, 0.8)
  })
}
function bunting(env, a, b, sag = 0.5, n = 14) {
  const pts = catenary(a, b, sag, n)
  env.scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#e8e0d0' })))
  const cols = ['#e8322a', '#f2c21c', '#2a8ae8', '#3cc24a', '#ff6fb0', '#ffffff']
  const tri = new THREE.BufferGeometry()
  tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.18, 0, 0, 0.18, 0, 0, 0, -0.42, 0]), 3))
  tri.computeVertexNormals()
  for (let i = 0; i < n; i++) {
    const p = pts[i].clone().lerp(pts[i + 1], 0.5)
    put(env.scene, tri, std({ map: T.grimeTex(i, cols[i % cols.length], 0.25), side: THREE.DoubleSide, roughness: 0.9 }), p.x, p.y, p.z, 0, Math.atan2(b[0] - a[0], b[2] - a[2]) + Math.PI / 2, 0)
  }
}

// ── 场景 ───────────────────────────────────────────────────────────
// frame：各景别的机位（dist 离角色多远、camY 机位高、lookY 看哪个高度），没写的用 mememv.js 里的默认值

/** 火墙（v0 / v1）：一圈 billboard 火焰围住焦黑的场地；variant field = 雨夜草地、火在远处 */
function buildFireWall(v) {
  const field = v === 'field'
  const env = newEnv('fireWall', {
    bg: field ? '#0b0d14' : '#160a06',
    fog: field ? '#10131c' : '#2a1208',
    near: 14,
    far: field ? 90 : 60,
    sky: field ? '#3a4a70' : '#ff8a3a',
    groundCol: '#1a0d06',
    hemi: field ? 0.5 : 0.65,
    sun: field ? '#8090c0' : '#ff7a2a',
    sunI: field ? 0.6 : 1.4,
    sunPos: [0, 4, -12],
    fill: 0.45,
    fillCol: field ? '#9fb0d8' : '#ffd0a0',
    grade: field ? 'night' : 'fire',
    bloom: 0.75,
    weather: field ? 'rain' : null,
    frame: { wide: { dist: 12, camY: 1.5, lookY: 1.8 } }
  })
  skyDome(env, field ? [[0, '#05060a'], [0.75, '#121a2e'], [1, '#3a1a10']] : [[0, '#070302'], [0.7, '#3a1206'], [1, '#c8501a']])
  const gm = field ? std({ map: T.rep(T.grassTex('#22351c', 2, 0.2), 40, 40) }) : std({ map: T.fileTex('concrete', [30, 30], '#4a3426'), roughness: 0.95 })
  terrain(env, gm, { amp: 1.2, seed: 4, flat: 9 })
  const R = field ? 38 : 17
  const list = []
  const n = field ? 70 : 96
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + K.hash(i, 9) * 0.05
    const r = R + K.hash(i, 2) * 3
    const h = (field ? 5 : 6.5) + K.hash(i, 3) * 4
    list.push([Math.sin(a) * r, -Math.cos(a) * r, h, h * 0.62])
  }
  // 前排矮一些的火苗（层次）
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2
    const r = R - 2.5 + K.hash(i, 8) * 1.5
    list.push([Math.sin(a) * r, -Math.cos(a) * r, 2.5 + K.hash(i, 4) * 2, 2.2])
  }
  // 镜头在 +z 那边：那一侧的火拿掉（远景机位会贴着火圈，近处的火苗会糊满画面）
  flames(env, field ? list : list.filter(([x, z]) => z < 2 || Math.abs(x) > 11), { seed: 2 })
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    if (!field && -Math.cos(a) * R > 2) continue
    glow(env.scene, '#ff6a1a', R * 0.8, Math.sin(a) * R, 3, -Math.cos(a) * R, 0.16)
  }
  const lights = []
  const LI = field ? 30 : 36
  for (const [x, z] of [[0, -R + 2], [-R * 0.7, -R * 0.4], [R * 0.7, -R * 0.4]]) {
    const L = new THREE.PointLight('#ff7a2a', LI, R * 2.2, 1.2)
    L.position.set(x, 3, z)
    env.scene.add(L)
    lights.push(L)
  }
  particles(env, 'ember', field ? 60 : 140, [-R, 0.5, -R, R, 12, 1], { color: '#ffa040', size: 0.16 })
  env.updaters.push((t) => {
    lights.forEach((L, i) => (L.intensity = LI * (0.8 + 0.35 * K.noise1(t * 4 + i * 3, 11))))
  })
  // 地上零星的红色血迹点（v1）
  if (v === 'band') {
    const red = basic({ color: '#7a0a0a' })
    for (let i = 0; i < 18; i++) put(env.scene, new THREE.CircleGeometry(0.08 + K.hash(i, 1) * 0.12, 6), red, (K.hash(i, 2) - 0.5) * 8, 0.02, (K.hash(i, 3) - 0.5) * 6 + 1, -Math.PI / 2)
    env.band = true
  }
  return env
}

/** 旧厂房（v0 7.5）：砖墙、高窗、中间铁桶燃火 */
function buildFactory() {
  const env = newEnv('factory', { bg: '#0d0806', fog: '#1e130c', near: 8, far: 40, sky: '#ffb070', groundCol: '#140a06', hemi: 0.35, fill: 0.25, fillCol: '#ffd0a0', grade: 'fire', bloom: 0.7, frame: { wide: { dist: 9, camY: 0.9, lookY: 2.2 } } })
  const brick = std({ map: T.rep(T.brickTex('#6e3324', '#8a7a6a', 2), 6, 3), roughness: 0.92 })
  const floor = std({ map: T.fileTex('concrete', [8, 8], '#6a5a4a'), roughness: 0.95 })
  ground(env, floor, 40)
  put(env.scene, new THREE.PlaneGeometry(30, 12), brick, 0, 6, -10)
  put(env.scene, new THREE.PlaneGeometry(30, 12), brick, -10, 6, 0, 0, Math.PI / 2)
  put(env.scene, new THREE.PlaneGeometry(30, 12), brick, 10, 6, 0, 0, -Math.PI / 2)
  const winM = std({ map: T.windowTex(6, 2, 1, '#9ab8d8', 3, '#2a2a2a'), emissive: '#ffffff', emissiveMap: T.windowGlowTex(6, 2, 1, '#6a88b0', 3), emissiveIntensity: 0.4, roughness: 0.4 })
  put(env.scene, new THREE.PlaneGeometry(16, 3.2), winM, 0, 8, -9.9)
  for (let i = 0; i < 4; i++) put(env.scene, new THREE.BoxGeometry(30, 0.4, 0.5), std({ map: T.rustTex(4), roughness: 0.7, metalness: 0.4 }), 0, 11, -8 + i * 5)
  // 火桶
  const barrel = new THREE.Group()
  barrel.position.set(0.2, 0, -1.2)
  env.scene.add(barrel)
  put(barrel, new THREE.CylinderGeometry(0.45, 0.42, 1.0, 9, 1, true), std({ map: T.rep(T.rustTex(2), 2, 1), roughness: 0.75, metalness: 0.5, side: THREE.DoubleSide }), 0, 0.5, 0)
  for (const y of [0.15, 0.85]) put(barrel, new THREE.TorusGeometry(0.45, 0.025, 4, 12), std({ map: T.rustTex(5), metalness: 0.6, roughness: 0.6 }), 0, y, 0, Math.PI / 2)
  flames(env, [[0.2, -1.2, 1.4, 0.9], [0.05, -1.25, 1.1, 0.7], [0.35, -1.1, 1.2, 0.7]], { y: 0.95, seed: 4 })
  const L = new THREE.PointLight('#ff8a3a', 25, 18, 1.4)
  L.position.set(0.2, 2, -1.2)
  env.scene.add(L)
  glow(env.scene, '#ff7a2a', 4.5, 0.2, 1.8, -1.2, 0.6)
  particles(env, 'ember', 50, [-0.4, 1, -1.8, 0.8, 5, -0.6], { color: '#ffb050', size: 0.07 })
  env.updaters.push((t) => (L.intensity = 25 * (0.75 + 0.4 * K.noise1(t * 6, 2))))
  env.spots = [[1.2, -0.5], [-1.2, 0.3], [2.6, 0.3], [-2.6, -0.4], [-0.6, -2.6]]
  return env
}

/** 雾天公园（v0 8.75）：地砖、低太阳、树影 */
function buildPark() {
  const env = newEnv('park', { bg: '#8c8e8a', fog: '#8f918c', near: 5, far: 38, sky: '#c8cac4', groundCol: '#4a4a46', hemi: 0.9, sun: '#fff2d8', sunI: 0.8, sunPos: [-6, 3, -20], grade: 'mute', bloom: 0.45 })
  skyDome(env, [[0, '#7e817c'], [0.75, '#a6a8a2'], [1, '#c9c6b8']])
  ground(env, std({ map: T.rep(T.tileTex('#8a8a84', '#5a5a56', 4, 6), 30, 30), roughness: 0.92 }), 200)
  glow(env.scene, '#fff4d8', 26, -8, 4, -60, 0.8)
  for (let i = 0; i < 26; i++) {
    const a = K.hash(i, 1) * Math.PI * 2
    const r = 7 + K.hash(i, 2) * 24
    const x = Math.sin(a) * r
    const z = -Math.abs(Math.cos(a) * r) - 2
    tree(env.scene, x, z, { h: 5 + K.hash(i, 3) * 4, sil: '#3a3d3a', kind: i % 4 === 0 ? 'dead' : 'round' })
  }
  for (const x of [-4, 4]) lamp(env, x, -3, { h: 4, light: false, color: '#f4f0e0', glowA: 0.4 })
  env.spots = [[0, 0], [-1.4, 0.4], [1.4, 0.4]]
  return env
}

/** 纯色空间（v0 15 / v1 / v2 12）：red 红底 + 镜面地板 / black 黑底中间一团粉光 / pink */
function buildVoid(v) {
  const col = v === 'black' ? '#030203' : v === 'pink' ? '#d23a7a' : '#c4121c'
  const env = newEnv('void', { bg: col, fog: col, near: 10, far: 34, sky: v === 'black' ? '#ffc0d8' : '#ffd0d0', groundCol: col, hemi: v === 'black' ? 0.55 : 1.0, sun: '#ffffff', sunI: 1.1, sunPos: [3, 6, 5], grade: v === 'black' ? 'romance' : 'red', bloom: 0.6 })
  const floor = put(env.scene, new THREE.CircleGeometry(60, 24), std({ color: v === 'black' ? '#0a0608' : col, roughness: 0.18, metalness: 0.55, envMapIntensity: 0.6 }), 0, 0, 0, -Math.PI / 2)
  void floor
  if (v === 'black') {
    glow(env.scene, '#ff9ac8', 9, 0, 2.2, -3, 0.9)
    glow(env.scene, '#ffffff', 3.5, 0, 2.2, -3, 0.6)
    particles(env, 'flake', 40, [-4, 0, -4, 4, 5, 1], { color: '#ffe0f0', size: 0.06, opacity: 0.8 })
  }
  // 脚下的涟漪
  const ring = T.memo('ripple', () => {
    const c = T.mk(256, 256)
    const x = c.getContext('2d')
    for (let i = 0; i < 6; i++) {
      x.strokeStyle = `rgba(255,255,255,${0.25 - i * 0.035})`
      x.lineWidth = 3
      x.beginPath()
      x.arc(128, 128, 30 + i * 16, 0, Math.PI * 2)
      x.stroke()
    }
    return T.toTex(c)
  })
  const rip = put(env.scene, new THREE.PlaneGeometry(4, 4), basic({ map: ring, transparent: true, depthWrite: false, opacity: 0.5, blending: THREE.AdditiveBlending }), 0, 0.015, 0, -Math.PI / 2)
  env.updaters.push((t) => {
    const k = (t * 0.5) % 1
    rip.scale.setScalar(0.6 + k * 1.2)
    rip.material.opacity = 0.45 * (1 - k)
  })
  return env
}

/** 阴天海面（v0 21）：低 poly 海浪、远处地平线泛红光 */
function buildSea(v) {
  const beach = v === 'beach'
  const env = newEnv('sea', {
    bg: beach ? '#cfd8de' : '#5a6878',
    fog: beach ? '#d8dfe2' : '#6a7684',
    near: 12,
    far: 90,
    sky: beach ? '#f0f4f6' : '#9aa6b4',
    groundCol: '#3a3a40',
    hemi: 1,
    sun: beach ? '#fff6e8' : '#ff9a7a',
    sunI: beach ? 1.1 : 0.9,
    sunPos: [0, 3, -30],
    grade: beach ? 'dreamy' : 'cold',
    bloom: 0.5
  })
  skyDome(env, beach ? [[0, '#a8c4d8'], [0.75, '#e6ecef'], [1, '#f6efe2']] : [[0, '#3e4a5a'], [0.72, '#7a8696'], [1, '#c08070']])
  const geo = new THREE.PlaneGeometry(220, 220, 70, 70)
  geo.rotateX(-Math.PI / 2)
  const base = geo.attributes.position.array.slice()
  const water = put(env.scene, geo, std({ color: beach ? '#6a9ab0' : '#3a4a5a', roughness: 0.3, metalness: 0.3, flatShading: true, envMapIntensity: 0.8 }), 0, beach ? -0.25 : -0.4, 0)
  const sand = beach ? terrain(env, std({ map: T.fileTex('plaster', [20, 20], '#e8dcc0'), roughness: 1 }), { amp: 0.4, seed: 8, flat: 6, size: 60, seg: 24 }) : null
  if (sand) sand.position.set(0, -0.02, 8)
  if (!beach) rock(env.scene, 1.6, 0, -0.9, 0, std({ map: T.fileTex('concrete', [1, 1], '#4a4a4c'), flatShading: true }), 3).scale.set(2, 0.6, 1.6)
  else {
    const boat = buildYacht()
    boat.scale.setScalar(0.8)
    boat.position.set(-14, -0.6, -26)
    boat.rotation.set(0.12, 0.8, 0.18)
    env.scene.add(boat)
  }
  env.updaters.push((t) => {
    const p = geo.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = base[i * 3]
      const z = base[i * 3 + 2]
      p.setY(i, Math.sin(x * 0.18 + t * 1.1) * 0.35 + Math.sin(z * 0.23 + t * 0.8 + x * 0.05) * 0.3)
    }
    p.needsUpdate = true
    geo.computeVertexNormals()
  })
  void water
  if (!beach) glow(env.scene, '#ff6a4a', 60, 0, 2, -90, 0.35)
  return env
}

/** 月面雪地（v1 5.0）：灰白岩地、黑色巨石、下雪；variant door = 黑色门框 + 地面泛红光 */
function buildMoon(v) {
  const env = newEnv('moon', { bg: '#0c0c0e', fog: '#1a1a1d', near: 10, far: 70, sky: '#c8c8cc', groundCol: '#222', hemi: 0.75, sun: '#f0f0f4', sunI: 1.3, sunPos: [-8, 10, 4], grade: 'mono', bloom: 0.4, weather: 'snow' })
  skyDome(env, [[0, '#040405'], [0.8, '#1c1c20'], [1, '#3a3a40']])
  terrain(env, std({ map: T.fileTex('concrete', [24, 24], '#d8d8dc'), roughness: 1 }), { amp: 2.4, seed: 9, flat: 6 })
  const dark = std({ map: T.fileTex('concrete', [1, 1], '#2a2a2c'), flatShading: true, roughness: 0.9 })
  for (let i = 0; i < 16; i++) {
    const a = K.hash(i, 4) * Math.PI * 2
    const r = 7 + K.hash(i, 5) * 22
    rock(env.scene, 0.8 + K.hash(i, 6) * 2.6, Math.sin(a) * r, 0.4, -Math.abs(Math.cos(a) * r), dark, i + 1)
  }
  rock(env.scene, 3.5, -7, 1.2, -9, dark, 40).scale.set(1, 1.8, 1)
  if (v === 'door') {
    const blk = std({ color: '#060606', roughness: 0.6 })
    put(env.scene, new THREE.BoxGeometry(0.35, 3.4, 0.35), blk, -1.1, 1.7, -1.5)
    put(env.scene, new THREE.BoxGeometry(0.35, 3.4, 0.35), blk, 1.1, 1.7, -1.5)
    put(env.scene, new THREE.BoxGeometry(2.55, 0.35, 0.35), blk, 0, 3.4, -1.5)
    const L = new THREE.PointLight('#ff2a2a', 9, 10, 1.5)
    L.position.set(0, 0.3, 0.5)
    env.scene.add(L)
    env.grade = 'monoRed'
  }
  return env
}

/** 舞台（v1 8.75 / 11.75）：黑地板、红幕、两束白光柱、红色树影 */
function buildStage(v) {
  const env = newEnv('stage', { bg: '#050203', fog: '#140306', near: 8, far: 40, sky: '#ff6a8a', groundCol: '#200308', hemi: 0.35, fill: 0.5, fillCol: '#ff7a9a', grade: 'stage', bloom: 0.8, frame: { wide: { dist: 13, camY: 2.2, lookY: 1.6 } } })
  ground(env, std({ map: T.fileTex('darkwood', [10, 10], '#3a2a2a'), roughness: 0.35, metalness: 0.2 }), 60)
  curtain(env, 22, 11, 0, 5.5, -6, '#9a0d18')
  curtain(env, 6, 11, -9, 5.5, -2, '#8a0a14', Math.PI / 2.4)
  curtain(env, 6, 11, 9, 5.5, -2, '#8a0a14', -Math.PI / 2.4)
  put(env.scene, new THREE.BoxGeometry(24, 1.2, 0.4), std({ map: T.velvetTex('#6a0810'), roughness: 0.8 }), 0, 10.6, -4)
  for (let i = 0; i < 7; i++) tree(env.scene, -9 + i * 3, -5.6, { h: 4 + K.hash(i, 3) * 2, sil: '#5a0610', kind: 'dead' })
  const beams = [beam(env, -2.5, 11, 1, '#ffffff', 12, 2.2, 0, -0.2, 0.3), beam(env, 2.5, 11, 1, '#ffffff', 12, 2.2, 0, 0.2, 0.3)]
  for (const [x, rz] of [[-2.5, -0.2], [2.5, 0.2]]) {
    const S = new THREE.SpotLight('#ffe8f0', 110, 30, 0.32, 0.5, 1.2)
    S.position.set(x, 11, 1)
    S.target.position.set(x + Math.sin(rz) * 11, 0, 1)
    env.scene.add(S, S.target)
  }
  const red = new THREE.PointLight('#ff2a4a', 40, 30, 1.2)
  red.position.set(0, 4, 4)
  env.scene.add(red)
  env.updaters.push((t, B) => {
    beams.forEach((b, i) => (b.material.opacity = 0.26 + 0.08 * Math.sin(t * 2 + i) + 0.08 * (B ? B.pulse : 0)))
  })
  env.spots = [[0, 0.5], [-2.4, 0], [2.4, 0], [0, -1.8], [-4, -0.6]]
  env.band = v === 'band'
  return env
}

/** 夜晚欧式庭院（v2）：砖拱门、路灯、蕨类、串灯、满月；variant garden = 花园（铁栅栏 + 灌木） */
function buildCourtyard(v) {
  const env = newEnv('courtyard', { bg: '#0a0e1c', fog: '#141a2a', near: 10, far: 50, sky: '#4a5a90', groundCol: '#2a1a10', hemi: 0.45, fill: 0.35, fillCol: '#ffd8a0', grade: 'warm', bloom: 0.75 })
  skyDome(env, [[0, '#04060e'], [0.7, '#141c34'], [1, '#2a2a40']])
  stars(env, 300, 250, 1.5)
  put(env.scene, new THREE.PlaneGeometry(9, 9), basic({ map: T.moonTex(2), transparent: true, fog: false, depthWrite: false }), 9, 22, -70)
  glow(env.scene, '#fff2c8', 26, 9, 22, -69.5, 0.35)
  ground(env, std({ map: T.rep(T.tileTex('#6a5a4c', '#2a2018', 8, 3), 14, 14), roughness: 0.85 }), 60)
  const brick = std({ map: T.brickTex('#8a4a32', '#b0a08a', 5) })
  if (v !== 'garden') {
    for (const [x, z, ry] of [[0, -7, 0], [-6.5, -2, Math.PI / 2], [6.5, -2, -Math.PI / 2]]) {
      const geo = archGeo(13, 6.5, 3.2, 4.6, 0.8)
      const tm = brick.clone()
      tm.map = T.rep(brick.map, 1, 1)
      put(env.scene, geo, tm, x, 0, z, 0, ry, 0)
      put(env.scene, new THREE.PlaneGeometry(3.1, 4.5), basic({ color: '#05060a' }), x + (ry ? 0 : 0), 2.25, z - (ry ? 0 : 0.5), 0, ry, 0)
    }
    stringLights(env, [-6, 5.5, -6.5], [6, 5.5, -6.5], 1.2, 18)
    stringLights(env, [-6, 5.3, -3], [6, 5.3, 1], 1.0, 18)
  } else {
    const iron = std({ color: '#121214', roughness: 0.4, metalness: 0.6 })
    for (let i = 0; i < 40; i++) put(env.scene, new THREE.BoxGeometry(0.05, 2.2, 0.05), iron, -10 + i * 0.5, 1.1, -3.5)
    put(env.scene, new THREE.BoxGeometry(20, 0.07, 0.07), iron, 0, 2.0, -3.5)
    const bush = std({ map: T.rep(T.grassTex('#24461e', 8), 2, 2), flatShading: true })
    for (let i = 0; i < 14; i++) put(env.scene, new THREE.IcosahedronGeometry(0.9 + K.hash(i, 2) * 0.6, 0), bush, -10 + i * 1.5, 0.6, -4.6 - K.hash(i, 3))
  }
  lamp(env, -3.6, -2.5, { h: 4.2, color: '#ffc870', intensity: 18, dist: 16 })
  lamp(env, 3.8, -3.2, { h: 4.2, color: '#ffc870', intensity: 18, dist: 16 })
  const fern = std({ map: T.fernTex('#3e7a30'), transparent: true, alphaTest: 0.4, side: THREE.DoubleSide })
  for (const [x, z] of [[-4.6, -5.5], [4.8, -5.4], [-5.2, 0.5], [5.4, 1]]) {
    put(env.scene, new THREE.CylinderGeometry(0.4, 0.3, 0.6, 8), std({ map: T.fileTex('plaster', [1, 1], '#a86a4a') }), x, 0.3, z)
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2
      const f = put(env.scene, new THREE.PlaneGeometry(0.7, 1.4), fern, x + Math.sin(a) * 0.3, 1.1, z + Math.cos(a) * 0.3, 0.6, a, 0)
      f.rotation.order = 'YXZ'
      f.rotation.set(-0.6, a, 0)
    }
  }
  env.spots = [[0, 0], [-1.3, 0.2], [1.3, 0.2]]
  return env
}

/** 雾里走钢丝（v2 4.0）：白雾天空、斜拉的绳子、树枝剪影、漂浮的白色碎片；角色站在绳上 */
function buildTightrope() {
  const env = newEnv('tightrope', { bg: '#e8e8e6', fog: '#eceae6', near: 6, far: 60, sky: '#ffffff', groundCol: '#9a9a96', hemi: 0.8, sun: '#ffffff', sunI: 0.5, sunPos: [0, 10, 5], grade: 'airy', bloom: 0.35, frame: { wide: { dist: 9, camY: -2.6, lookY: 1.1 }, mid: { dist: 5, camY: -1.2, lookY: 1.3 }, close: { dist: 2.8, camY: 0.5, lookY: 1.6 }, face: { dist: 1.8, camY: 1.4, lookY: 1.62 } } })
  skyDome(env, [[0, '#f4f4f2'], [0.6, '#e6e6e2'], [1, '#d8d8d2']])
  const a = new THREE.Vector3(-16, 4.6, -1)
  const b = new THREE.Vector3(16, 1.4, -1)
  const len = a.distanceTo(b)
  const rope = put(env.scene, new THREE.CylinderGeometry(0.05, 0.05, len, 5), std({ color: '#2a2622', roughness: 0.8 }), 0, (a.y + b.y) / 2, -1)
  rope.rotation.z = Math.PI / 2 + Math.atan2(b.y - a.y, b.x - a.x)
  env.ropeY = (x) => K.lerp(a.y, b.y, (x - a.x) / (b.x - a.x))
  env.ropeAngle = Math.atan2(b.y - a.y, b.x - a.x)
  for (const [x, y, s, flip] of [[-9, 8, 12, 1], [10, 9, 11, -1], [-11, 1, 8, 1]]) {
    const m = put(env.scene, new THREE.PlaneGeometry(s, s), basic({ map: T.branchTex(Math.abs(x), '#1a1c1e'), transparent: true, depthWrite: false, side: THREE.DoubleSide }), x, y, -6)
    m.scale.x = flip
  }
  lamp(env, -4, -8, { h: 3, light: false, glowA: 0.3 })
  particles(env, 'flake', 70, [-12, -2, -8, 12, 12, 2], { color: '#ffffff', size: 0.22, opacity: 0.95, normal: true })
  env.spots = [[0, -1], [-2, -1], [2, -1]]
  env.onRope = true
  return env
}

/** 沙漠盐滩（v3）：白沙、远山、大太阳、锈铁架子；variant ruins = 白色断墙 + 小方箱 */
function buildDesert(v) {
  const env = newEnv('desert', { bg: '#cfe0ee', fog: '#e4ecf0', near: 20, far: 160, sky: '#e8f2ff', groundCol: '#d8ccb0', hemi: 0.7, sun: '#fff4dc', sunI: 1.3, sunPos: [6, 12, -10], grade: 'dreamy', bloom: 0.5 })
  skyDome(env, [[0, '#6a9fd8'], [0.6, '#b8d4ea'], [1, '#f2efe6']])
  glow(env.scene, '#fffaf0', 40, -20, 30, -150, 0.9)
  glow(env.scene, '#ffffff', 12, -20, 30, -149, 1)
  terrain(env, std({ map: T.fileTex('plaster', [40, 40], '#f2ece0'), roughness: 1 }), { amp: 0.5, seed: 12, flat: 10, size: 300, seg: 40 })
  const mtn = std({ color: '#9aa8b8', flatShading: true, roughness: 1 })
  for (let i = 0; i < 9; i++) put(env.scene, new THREE.ConeGeometry(14 + K.hash(i, 1) * 14, 8 + K.hash(i, 2) * 9, 5), mtn, -110 + i * 28, 3, -140 - K.hash(i, 3) * 10, 0, K.hash(i, 4) * 3, 0)
  if (v === 'ruins') {
    const wall = std({ map: T.fileTex('plaster', [2, 1], '#f4f0e8'), roughness: 0.95, flatShading: true })
    const sh = new THREE.Shape()
    const pts = [[-4, 0], [4, 0], [4, 2.4], [3.1, 3.2], [2.2, 2.6], [1.1, 3.6], [-0.4, 2.9], [-1.6, 3.4], [-2.9, 2.2], [-4, 2.8]]
    pts.forEach(([x, y], i) => (i ? sh.lineTo(x, y) : sh.moveTo(x, y)))
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.6, bevelEnabled: false })
    const uv = geo.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.25, uv.getY(i) * 0.25)
    put(env.scene, geo, wall, 0, 0, -4)
    for (let i = 0; i < 4; i++) put(env.scene, new THREE.BoxGeometry(0.7, 0.7, 0.7), wall, -3 + i * 2.1, 0.35, -2 + K.hash(i, 3) * 1.2, 0, K.hash(i, 4), 0)
  } else {
    const rust = std({ map: T.rep(T.rustTex(7), 1, 3), roughness: 0.7, metalness: 0.4 })
    for (const [x, z] of [[-6, -6], [5, -9], [-14, -16], [12, -20]]) {
      const g = new THREE.Group()
      g.position.set(x, 0, z)
      for (const [dx, dz] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) put(g, new THREE.BoxGeometry(0.16, 3.2, 0.16), rust, dx, 1.6, dz)
      for (const s of [-1.5, 1.5]) {
        put(g, new THREE.BoxGeometry(3.2, 0.16, 0.16), rust, 0, 3.2, s)
        put(g, new THREE.BoxGeometry(0.16, 0.16, 3.2), rust, s, 3.2, 0)
      }
      put(g, new THREE.BoxGeometry(3.4, 0.05, 3.4), std({ map: T.rustTex(9), roughness: 0.8, metalness: 0.3, side: THREE.DoubleSide }), 0, 3.32, 0, 0.05, 0, 0.04)
      g.rotation.y = K.hash(x, z) * 1.5
      env.scene.add(g)
    }
  }
  env.runnable = true
  return env
}

/** 草地 + 白花 + 彩虹（v3 12.25 / 25） */
function buildMeadow() {
  const env = newEnv('meadow', { bg: '#8ec4f0', fog: '#cfe4f4', near: 25, far: 140, sky: '#d8ecff', groundCol: '#4a7a30', hemi: 0.75, sun: '#fff6e0', sunI: 1.3, sunPos: [5, 12, 6], grade: 'dreamy', bloom: 0.45 })
  skyDome(env, [[0, '#3a86d8'], [0.6, '#8ec4f0'], [1, '#e6f2fa']])
  for (let i = 0; i < 7; i++) {
    const c = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.cloudTex(i + 1), transparent: true, depthWrite: false, fog: false }))
    c.scale.set(40 + K.hash(i, 1) * 30, 18 + K.hash(i, 2) * 10, 1)
    c.position.set(-80 + i * 26, 28 + K.hash(i, 3) * 14, -120)
    env.scene.add(c)
  }
  const land = terrain(env, std({ map: T.rep(T.grassTex('#4f8f34', 9), 50, 50), roughness: 1 }), { amp: 2.2, seed: 21, flat: 8, size: 220 })
  const fl = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.22, 0.22), new THREE.MeshStandardMaterial({ map: T.flowerTex('#ffffff', '#f2c21c'), transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.9 }), 900)
  const m4 = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  for (let i = 0; i < 900; i++) {
    const r = 1.5 + Math.sqrt(K.hash(i, 1)) * 26
    const a = K.hash(i, 2) * Math.PI * 2
    q.setFromEuler(new THREE.Euler(-1.2 + K.hash(i, 3) * 0.6, K.hash(i, 4) * 6, 0))
    const fx = Math.sin(a) * r
    const fz = Math.cos(a) * r - 4
    m4.compose(new THREE.Vector3(fx, land.userData.heightAt(fx, fz) + 0.18 + K.hash(i, 5) * 0.25, fz), q, new THREE.Vector3(1, 1, 1))
    fl.setMatrixAt(i, m4)
  }
  env.scene.add(fl)
  const rb = T.memo('rainbow', () => {
    const c = T.mk(512, 256)
    const g = c.getContext('2d')
    const cols = ['#ff3a3a', '#ff9a2a', '#ffe82a', '#4ad04a', '#3a9aff', '#5a4aff', '#b04aff']
    cols.forEach((col, i) => {
      g.strokeStyle = col
      g.lineWidth = 14
      g.globalAlpha = 0.55
      g.beginPath()
      g.arc(256, 256, 236 - i * 13, Math.PI, 0)
      g.stroke()
    })
    const t = T.toTex(c)
    return t
  })
  put(env.scene, new THREE.PlaneGeometry(120, 60), basic({ map: rb, transparent: true, depthWrite: false, fog: false, opacity: 0.75 }), 10, 0, -110)
  const white = std({ map: T.fileTex('plaster', [1, 1], '#f8f8f6'), roughness: 0.9 })
  for (let i = 0; i < 5; i++) put(env.scene, new THREE.BoxGeometry(5 + K.hash(i, 1) * 5, 4 + K.hash(i, 2) * 6, 5), white, -30 + i * 14, 2, -60 - K.hash(i, 3) * 10)
  return env
}

/** 混凝土拱廊（v3 17）：一连串拱门往深处排，墙头长草，门里透蓝光 */
function buildArches() {
  const env = newEnv('arches', { bg: '#c8d0d4', fog: '#d6dcde', near: 8, far: 70, sky: '#f0f4f6', groundCol: '#8a8a84', hemi: 0.75, sun: '#fff8ea', sunI: 1.1, sunPos: [6, 10, 8], grade: 'natural', bloom: 0.5 })
  skyDome(env, [[0, '#9cc0dc'], [1, '#eef2f2']])
  ground(env, std({ map: T.fileTex('concrete', [10, 30], '#c0bdb6'), roughness: 0.95 }), 200)
  const conc = std({ map: T.fileTex('concrete', [1, 1], '#e4e2dc'), roughness: 0.95 })
  const grass = std({ map: T.rep(T.grassTex('#4e8a34', 4), 6, 1), flatShading: true })
  const geo = archGeo(9, 6.5, 4.6, 5.2, 1.2)
  for (let i = 0; i < 10; i++) {
    const z = -4 - i * 5.5
    put(env.scene, geo, conc, 0, 0, z)
    put(env.scene, new THREE.BoxGeometry(9.2, 0.5, 1.4), grass, 0, 6.7, z)
  }
  const blue = new THREE.PointLight('#5ab0ff', 30, 30, 1.2)
  blue.position.set(0, 3, -50)
  env.scene.add(blue)
  glow(env.scene, '#8ac8ff', 10, 0, 2.6, -56, 0.7)
  env.runnable = true
  return env
}

export const NEON = ['#ffe600', '#c040ff', '#ff3cc8', '#40ff60', '#4060ff', '#ff5030']

/** 每拍换一种霓虹色的几盏灯（v4） */
function neonLights(env, spots) {
  const lights = spots.map(([x, y, z]) => {
    const L = new THREE.PointLight('#ffffff', 16, 26, 1.1)
    L.position.set(x, y, z)
    env.scene.add(L)
    return { L, s: glow(env.scene, '#ffffff', 1.6, x, y, z, 0.35) }
  })
  env.updaters.push((t, B) => {
    const idx = B ? Math.floor(B.pos) : Math.floor(t * 2)
    lights.forEach((it, i) => {
      const c = new THREE.Color(NEON[(idx + i * 2) % NEON.length])
      it.L.color.copy(c)
      it.s.material.color.copy(c)
      it.L.intensity = 14 + 10 * (B ? B.pulse : 0)
    })
    const c0 = new THREE.Color(NEON[idx % NEON.length])
    env.hemi.color.copy(c0).multiplyScalar(0.55)
    env.beatTint = c0
  })
}

/** 泳池派对（v4）：警车泡在泳池里、对岸一排小屋、救生椅、别墅；variant yacht 夜里码头游艇 / roof 屋顶边沿 */
function buildPool(v) {
  const env = newEnv('pool', { bg: '#05040c', fog: '#0a0818', near: 14, far: 70, sky: '#6a5aa0', groundCol: '#1a1020', hemi: 0.45, fill: 0.3, fillCol: '#c0a0ff', grade: 'neon', bloom: 0.9 })
  skyDome(env, [[0, '#020208'], [0.75, '#0e0c24'], [1, '#2a1a3a']])
  stars(env, 200, 250, 1.4)
  if (v === 'yacht') {
    const sea = put(env.scene, new THREE.PlaneGeometry(300, 300), std({ map: T.rep(T.waterTex('sea', 3), 30, 30), color: '#30405a', roughness: 0.25, metalness: 0.4 }), 0, -0.3, 0, -Math.PI / 2)
    void sea
    put(env.scene, new THREE.BoxGeometry(6, 0.3, 14), std({ map: T.rep(T.plankTex('#7a5a3a', 6), 1, 3) }), -6.5, 0, 0)
    const boat = buildYacht()
    boat.position.set(0, -0.3, -4)
    boat.rotation.y = 0.35
    env.scene.add(boat)
    for (let i = 0; i < 18; i++) {
      const b = put(env.scene, new THREE.BoxGeometry(3 + K.hash(i, 1) * 4, 4 + K.hash(i, 2) * 14, 3), std({ map: T.windowTex(4, 6, 0.5, '#ffd27a', i), emissive: '#ffffff', emissiveMap: T.windowGlowTex(4, 6, 0.5, '#ffd27a', i), emissiveIntensity: 0.8 }), -60 + i * 7, 2, -70)
      b.position.y = b.geometry.parameters.height / 2 - 0.3
    }
    neonLights(env, [[-4, 5, -2], [4, 6, -6], [0, 4, 4]])
    // 船头甲板（船身绕 y 转了 0.35）+ 码头
    env.spots = [[1.0, -1.2, 1.45], [0.18, -0.87, 1.45], [1.88, -1.49, 1.45], [-6.5, 1, 0.15], [-6.2, 3, 0.15]]
    return env
  }
  if (v === 'roof') {
    put(env.scene, new THREE.BoxGeometry(30, 1, 6), std({ map: T.fileTex('concrete', [8, 2], '#7a7480') }), 0, -0.5, -1)
    put(env.scene, new THREE.BoxGeometry(30, 0.5, 0.5), std({ map: T.fileTex('concrete', [8, 1], '#8a8490') }), 0, 0.25, 1.8)
    for (let i = 0; i < 26; i++) {
      const h = 10 + K.hash(i, 2) * 30
      put(env.scene, new THREE.BoxGeometry(5 + K.hash(i, 1) * 5, h, 5), std({ map: T.windowTex(5, 10, 0.4, '#ffd27a', i + 3), emissive: '#ffffff', emissiveMap: T.windowGlowTex(5, 10, 0.4, '#ffe0a0', i + 3), emissiveIntensity: 0.9 }), -70 + i * 6, -h / 2 - 3 + K.hash(i, 3) * 6, -40 - K.hash(i, 4) * 30)
    }
    neonLights(env, [[-6, 4, 3], [6, 4, 3], [0, 6, -3]])
    env.spots = [[0, 0], [-1.6, 0], [1.6, 0], [-3.2, 0], [3.2, 0]]
    return env
  }
  // 泳池：四块池岸围出池子，池底瓷砖，水面自发光、焦散往一个方向流
  const deck = std({ map: T.rep(T.tileTex('#d8d0c4', '#a89c8c', 6, 8), 6, 6), roughness: 0.6 })
  const PW = 10
  const PD = 7
  const PZ = -4
  put(env.scene, new THREE.BoxGeometry(60, 0.4, 30), deck, 0, -0.2, PZ + PD / 2 + 15)
  put(env.scene, new THREE.BoxGeometry(60, 0.4, 30), deck, 0, -0.2, PZ - PD / 2 - 15)
  put(env.scene, new THREE.BoxGeometry(25, 0.4, PD), deck, -PW / 2 - 12.5, -0.2, PZ)
  put(env.scene, new THREE.BoxGeometry(25, 0.4, PD), deck, PW / 2 + 12.5, -0.2, PZ)
  const poolTile = std({ map: T.rep(T.tileTex('#5ab0d8', '#3a80a8', 8, 2, true), 3, 1), roughness: 0.3 })
  put(env.scene, new THREE.BoxGeometry(PW, 0.1, PD), poolTile, 0, -1.8, PZ)
  for (const s of [-1, 1]) {
    put(env.scene, new THREE.PlaneGeometry(PW, 1.8), poolTile, 0, -0.9, PZ - s * PD / 2, 0, s < 0 ? Math.PI : 0)
    put(env.scene, new THREE.PlaneGeometry(PD, 1.8), poolTile, s * PW / 2, -0.9, PZ, 0, -s * Math.PI / 2)
  }
  const wt = T.rep(T.waterTex('pool', 2), 3, 2)
  const water = put(env.scene, new THREE.PlaneGeometry(PW, PD), std({ map: wt, emissive: '#2a9ae8', emissiveMap: wt, emissiveIntensity: 0.9, transparent: true, opacity: 0.85, roughness: 0.1, metalness: 0.2 }), 0, -0.18, PZ, -Math.PI / 2)
  env.updaters.push((t) => {
    wt.offset.set(t * 0.03, t * 0.02)
    water.position.y = -0.18 + Math.sin(t * 1.3) * 0.01
  })
  const car = buildCar('police')
  car.position.set(0, -1.05, PZ)
  car.rotation.y = 0.25
  env.scene.add(car)
  env.updaters.push((t, B) => {
    const idx = B ? Math.floor(B.pos * 2) : Math.floor(t * 4)
      ; (car.userData.bar || []).forEach((it, i) => {
        const on = (idx + i) % 2 === 0
        it.m.material.color.copy(it.c).multiplyScalar(on ? 1.6 : 0.25)
        it.s.material.opacity = on ? 0.95 : 0.1
      })
  })
  // 对岸：彩色更衣小屋 + 救生椅 + 棕榈树 + 别墅
  const cols = ['#ff7fae', '#ffd23a', '#ff9a3a', '#5ad06a', '#6ab0ff']
  for (let i = 0; i < 5; i++) {
    const g = new THREE.Group()
    g.position.set(-9 + i * 4.2, 0, PZ - PD / 2 - 4)
    put(g, new THREE.BoxGeometry(2.6, 2.4, 2.2), std({ map: T.stripeTex(cols[i], '#ffffff', 8), roughness: 0.8 }), 0, 1.2, 0)
    const roof = put(g, new THREE.CylinderGeometry(1.7, 1.7, 2.6, 3), std({ map: T.grimeTex(i, cols[i], 0.2), roughness: 0.7 }), 0, 2.95, 0, 0, 0, Math.PI / 2)
    roof.scale.set(1, 1, 0.75)
    put(g, new THREE.PlaneGeometry(1, 1.8), std({ color: '#1a1410' }), 0, 0.9, 1.11)
    env.scene.add(g)
  }
  const white = std({ map: T.grimeTex(4, '#f4f4f0', 0.15) })
  const chair = new THREE.Group()
  chair.position.set(7.5, 0, PZ + 1)
  for (const [x, z] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) put(chair, new THREE.BoxGeometry(0.1, 2.6, 0.1), white, x, 1.3, z, x * 0.1, 0, z * 0.1)
  put(chair, new THREE.BoxGeometry(1.2, 0.1, 1), white, 0, 2.6, 0)
  put(chair, new THREE.BoxGeometry(1.2, 1, 0.1), white, 0, 3.1, -0.5)
  env.scene.add(chair)
  const trunk = std({ map: T.fileTex('wood', [1, 3], '#8a6a4a'), flatShading: true })
  const leaf = std({ map: T.fernTex('#2a7a3a'), transparent: true, alphaTest: 0.4, side: THREE.DoubleSide })
  for (const x of [-13, 12, 16]) {
    put(env.scene, new THREE.CylinderGeometry(0.18, 0.28, 7, 5), trunk, x, 3.5, PZ - 7, 0, 0, 0.08)
    for (let k = 0; k < 7; k++) {
      const f = put(env.scene, new THREE.PlaneGeometry(1.2, 3.6), leaf, x + 0.3, 7, PZ - 7)
      f.rotation.order = 'YXZ'
      f.rotation.set(-1.1, (k / 7) * Math.PI * 2, 0)
      f.translateY(1.4)
    }
  }
  const mansion = put(env.scene, new THREE.BoxGeometry(34, 9, 8), std({ map: T.windowTex(14, 3, 0.7, '#ffd27a', 9, '#e8e2d4'), emissive: '#ffffff', emissiveMap: T.windowGlowTex(14, 3, 0.7, '#ffcf80', 9), emissiveIntensity: 0.85 }), 0, 4.5, -26)
  void mansion
  put(env.scene, new THREE.PlaneGeometry(1.6, 2), std({ map: T.signTex('POOL RULES'), roughness: 0.6 }), -5.5, 1.6, PZ - PD / 2 - 2.6)
  neonLights(env, [[-6, 5, -8], [6, 5, -8], [0, 6, 4]])
  env.spots = [[0, PZ, 0.52], [-2.6, 1.5], [2.6, 1.5], [-4.5, 1.8], [4.5, 1.8]]
  env.crowd = Array.from({ length: 7 }, (_, i) => [-7.5 + i * 2.5, PZ - PD / 2 - 1.6])
  return env
}

/** 白瓷砖洗手间走廊（v4 0.0，夜视绿） */
function buildBathroom() {
  const env = newEnv('bathroom', { bg: '#0a0c0a', fog: '#1a1c1a', near: 6, far: 30, sky: '#f0fff0', groundCol: '#444', hemi: 0.7, fill: 0.4, grade: 'nv', bloom: 0.6, frame: { wide: { dist: 9, camY: 1.7, lookY: 1.5 } } })
  const tile = std({ map: T.rep(T.tileTex('#e8ecea', '#9aa09c', 8, 4, true), 3, 2), roughness: 0.35 })
  const floor = std({ map: T.rep(T.tileTex('#c8ccc8', '#6a706c', 6, 5), 4, 10), roughness: 0.4 })
  put(env.scene, new THREE.PlaneGeometry(5, 40), floor, 0, 0, -10, -Math.PI / 2)
  for (const s of [-1, 1]) put(env.scene, new THREE.PlaneGeometry(40, 3.4), tile, s * 2.4, 1.7, -10, 0, (-s * Math.PI) / 2)
  put(env.scene, new THREE.PlaneGeometry(5, 3.4), tile, 0, 1.7, -28)
  put(env.scene, new THREE.PlaneGeometry(5, 40), std({ color: '#9aa09c' }), 0, 3.4, -10, Math.PI / 2)
  for (let i = 0; i < 6; i++) {
    put(env.scene, new THREE.BoxGeometry(0.2, 0.06, 1.6), basic({ color: '#f4fff8' }), 0, 3.36, -2 - i * 4.5)
    const L = new THREE.PointLight('#e8fff0', 8, 8, 1.6)
    L.position.set(0, 3.1, -2 - i * 4.5)
    env.scene.add(L)
  }
  for (let i = 0; i < 6; i++) put(env.scene, new THREE.BoxGeometry(0.06, 2.2, 1.2), std({ map: T.grimeTex(i, '#7a8a80', 0.2) }), -2.35, 1.2, -3 - i * 3)
  env.spots = [[0, 0], [-0.9, -6], [0.9, -8]]
  return env
}

/** 往镜头这边流过来的一排东西（车在开 / 跑步时背景后退）：z 在 [z0, z1] 里循环 */
function scroller(env, group, speed, z0, z1) {
  const items = group.children.map((c) => ({ c, z: c.position.z }))
  const span = z1 - z0
  env.updaters.push((t) => {
    for (const it of items) it.c.position.z = z0 + ((((it.z - z0 + t * speed) % span) + span) % span)
  })
}

/** 黄昏乡村公路（v5 0.0 / 2.75）：红色敞篷跑车、树、电线杆、粉橙色雾；variant drive = 车在开（路边往后流） */
function buildRoad(v) {
  const drive = v === 'drive'
  const env = newEnv('road', { bg: '#e8a890', fog: '#e6a48c', near: 12, far: 80, sky: '#ffc8a8', groundCol: '#5a4a3a', hemi: 0.95, sun: '#ffb27a', sunI: 1.4, sunPos: [-5, 4, -20], grade: 'dusk', bloom: 0.55 })
  skyDome(env, [[0, '#7a6a9a'], [0.55, '#e89a90'], [1, '#ffcf98']])
  ground(env, std({ map: T.rep(T.grassTex('#5a6a34', 6, 0.4), 60, 60) }), 300, -0.02)
  const roadMap = T.rep(T.roadTex('country', 2), 1, 30)
  put(env.scene, new THREE.PlaneGeometry(7, 300), std({ map: roadMap, roughness: 0.85 }), 0, 0, -100, -Math.PI / 2)
  const side = new THREE.Group()
  env.scene.add(side)
  for (let i = 0; i < 24; i++) {
    const s = i % 2 ? 1 : -1
    tree(side, s * (6 + K.hash(i, 1) * 8), -i * 7 + 20, { h: 5 + K.hash(i, 2) * 4, leaf: '#4a5a2a', kind: i % 5 === 0 ? 'pine' : 'round' })
  }
  const pole = std({ map: T.fileTex('wood', [1, 4], '#5a4030') })
  const poles = []
  for (let i = 0; i < 10; i++) {
    const z = -i * 18 + 10
    const g = new THREE.Group()
    g.position.set(5, 0, z)
    put(g, new THREE.CylinderGeometry(0.1, 0.13, 8, 5), pole, 0, 4, 0)
    put(g, new THREE.BoxGeometry(1.8, 0.12, 0.12), pole, 0, 7.4, 0)
    side.add(g)
    poles.push([5, 7.4, z])
  }
  if (!drive) for (let i = 0; i + 1 < poles.length; i++) for (const dx of [-0.8, 0.8]) {
    const a = [poles[i][0] + dx, poles[i][1], poles[i][2]]
    const b = [poles[i + 1][0] + dx, poles[i + 1][1], poles[i + 1][2]]
    env.scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(catenary(a, b, 0.8, 10)), new THREE.LineBasicMaterial({ color: '#2a2020' })))
  }
  const car = buildCar('convertible')
  env.props.add(car)
  env.car = car
  env.seats = car.userData.seats.map(([x, z]) => [x, z, car.userData.seatY])
  if (drive) {
    scroller(env, side, 9, -150, 25)
    env.updaters.push((t) => {
      roadMap.offset.y = (t * 9) / 10
      car.position.y = 0.02 * Math.sin(t * 9)
    })
  }
  env.spots = [[-0.45, -0.1, 0.42], [0.45, -0.1, 0.42], [-2.6, 2], [2.6, 2]]
  env.frame = { wide: { dist: 11, camY: 0.9, lookY: 1.4 }, mid: { dist: 6, camY: 1.3, lookY: 1.6 }, close: { dist: 3.2, camY: 1.8, lookY: 1.8 } }
  return env
}

/** 木板房小巷（v5 5.25）：两排木板房、暖色壁灯 */
function buildAlley() {
  const env = newEnv('alley', { bg: '#080a12', fog: '#121420', near: 8, far: 45, sky: '#3a4a70', groundCol: '#2a1a10', hemi: 0.35, fill: 0.3, fillCol: '#ffcf90', grade: 'warm', bloom: 0.7 })
  skyDome(env, [[0, '#04050a'], [0.8, '#151a2c'], [1, '#2a2430']])
  ground(env, std({ map: T.rep(T.plankTex('#5a4430', 3, 8), 4, 30), roughness: 0.9 }), 120)
  for (const s of [-1, 1]) for (let i = 0; i < 8; i++) {
    const z = 4 - i * 6
    const h = 4 + K.hash(i, s + 3) * 3
    const col = ['#6a4a34', '#5a5040', '#7a5a3a', '#4a3a30'][i % 4]
    const g = new THREE.Group()
    g.position.set(s * 4.2, 0, z)
    put(g, new THREE.BoxGeometry(3, h, 5.6), std({ map: T.rep(T.plankTex(col, i + 1, 8), 1.5, h / 4) }), 0, h / 2, 0)
    const roof = put(g, new THREE.CylinderGeometry(2.2, 2.2, 5.8, 3), std({ map: T.plankTex('#3a2a20', 9, 10) }), 0, h + 0.6, 0, Math.PI / 2, 0, 0)
    roof.scale.set(1, 1, 0.45)
    put(g, new THREE.PlaneGeometry(0.9, 1.1), std({ color: '#ffcf7a', emissive: '#ffb050', emissiveIntensity: 1.1 }), -s * 1.51, 2.2, 0.8, 0, (-s * Math.PI) / 2, 0)
    if (i % 2 === 0) lamp(env, s * 2.6, z - 1.5, { h: 2.8, color: '#ffc070', intensity: 8, dist: 9, glow: 1.6 }).visible = true
    env.scene.add(g)
  }
  env.spots = [[-0.6, 0], [0.6, 0], [0, -1.5]]
  return env
}

/** 夜里铁丝网 + 三角彩旗（v5 8.0） */
function buildFence() {
  const env = newEnv('fence', { bg: '#060812', fog: '#0c1020', near: 8, far: 50, sky: '#4a5a8a', groundCol: '#142010', hemi: 0.45, fill: 0.4, fillCol: '#c8d0ff', grade: 'night', bloom: 0.65 })
  skyDome(env, [[0, '#020308'], [0.8, '#0e1428'], [1, '#1a2238']])
  stars(env, 400, 250, 1.6)
  ground(env, std({ map: T.rep(T.grassTex('#2a4a22', 13), 40, 40) }), 200)
  const fence = put(env.scene, new THREE.PlaneGeometry(30, 3), std({ map: T.rep(T.chainTex(), 60, 6), transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, metalness: 0.6, roughness: 0.4 }), 0, 1.5, -3)
  void fence
  const post = std({ color: '#7a7e84', metalness: 0.7, roughness: 0.4 })
  for (let i = 0; i < 11; i++) put(env.scene, new THREE.CylinderGeometry(0.05, 0.05, 3.1, 6), post, -15 + i * 3, 1.55, -3)
  bunting(env, [-12, 3.6, -2.9], [0, 3.6, -2.9], 0.7, 12)
  bunting(env, [0, 3.6, -2.9], [12, 3.6, -2.9], 0.7, 12)
  for (let i = 0; i < 10; i++) tree(env.scene, -20 + i * 4.5, -14 - K.hash(i, 2) * 6, { h: 6 + K.hash(i, 3) * 3, sil: '#060a0c' })
  lamp(env, -6, -2, { h: 4, color: '#e0e8ff', intensity: 14, dist: 14 })
  env.spots = [[0, 0], [-1.4, 0.3], [1.4, 0.3]]
  return env
}

/** 夜晚森林（v5 10.25）：红色树干、萤火虫、星空 */
function buildForest() {
  const env = newEnv('forest', { bg: '#04050c', fog: '#0a0c18', near: 6, far: 40, sky: '#6a5a9a', groundCol: '#140a06', hemi: 0.4, fill: 0.35, fillCol: '#ffb0c0', grade: 'nightWarm', bloom: 0.8 })
  skyDome(env, [[0, '#020208'], [1, '#141030']])
  stars(env, 600, 250, 1.6)
  ground(env, std({ map: T.rep(T.grassTex('#2a2414', 17, 0.6), 30, 30) }), 160)
  const bark = std({ map: T.fileTex('darkwood', [1, 4], '#b04a2a'), flatShading: true, roughness: 0.85 })
  for (let i = 0; i < 40; i++) {
    const a = K.hash(i, 1) * Math.PI * 2
    const r = 4 + K.hash(i, 2) * 18
    const x = Math.sin(a) * r
    const z = -Math.abs(Math.cos(a)) * r + 2
    if (Math.abs(x) < 2.5 && z > -3) continue
    put(env.scene, new THREE.CylinderGeometry(0.18 + K.hash(i, 3) * 0.2, 0.3 + K.hash(i, 3) * 0.2, 14, 6), bark, x, 7, z)
  }
  particles(env, 'firefly', 120, [-10, 0.3, -14, 10, 4, 3], { color: '#ffe680', size: 0.12 })
  const L = new THREE.PointLight('#ff9a7a', 12, 16, 1.3)
  L.position.set(0, 3, 2)
  env.scene.add(L)
  env.spots = [[-0.7, 0], [0.7, 0], [0, -1.5]]
  return env
}

/** 宇宙星云（v5 13.5）：橙红火焰环 + 蓝色星空，角色漂浮 */
function buildNebula() {
  const env = newEnv('nebula', { bg: '#000000', sky: '#a0a0ff', groundCol: '#000000', hemi: 0.25, sun: '#ffd0a0', sunI: 1.2, sunPos: [0, 0, -10], fill: 0.1, grade: 'space', bloom: 0.9 })
  // 贴图的 u = 0.5（星云环的中心）在球的 +x 方向：绕 y 转 90° 转到镜头正前方（-z）
  const sky = put(env.scene, new THREE.SphereGeometry(200, 32, 16), basic({ map: T.nebulaTex(2), side: THREE.BackSide, fog: false, depthWrite: false }), 0, 0, 0, 0, Math.PI / 2, 0)
  sky.renderOrder = -10
  stars(env, 700, 180, 1.8)
  env.updaters.push((t) => (sky.rotation.y = Math.PI / 2 + t * 0.01))
  env.spots = [[0, 0, 0.6], [-1.6, 0.4, 1.2], [1.6, -0.4, 0.2]]
  env.floating = true
  return env
}

/** 深夜公路（v5 15.5）：黄色双实线、绿色路灯、满月；variant space = 太空公路（大地球 + 星空 + 车流） */
function buildNightRoad(v) {
  const space = v === 'space'
  const env = newEnv('nightRoad', { bg: space ? '#010108' : '#03050c', fog: space ? null : '#060a14', near: 12, far: 90, sky: '#5a6a9a', groundCol: '#0a0a0a', hemi: 0.4, sun: space ? '#c8d8ff' : '#a8b8ff', sunI: 0.7, sunPos: [6, 8, -10], fill: 0.45, fillCol: '#d0d8ff', grade: space ? 'space' : 'night', bloom: 0.75 })
  if (space) {
    stars(env, 1200, 220, 1.8)
    const earth = put(env.scene, new THREE.SphereGeometry(70, 48, 24), std({ map: T.earthTex(5), roughness: 0.8, emissive: '#0a1a3a', emissiveIntensity: 0.4 }), 0, -40, -160)
    glow(env.scene, '#6ab0ff', 190, 0, -40, -150, 0.35)
    env.updaters.push((t) => (earth.rotation.y = t * 0.02))
  } else {
    skyDome(env, [[0, '#010206'], [0.8, '#0a1224'], [1, '#18223a']])
    stars(env, 500, 250, 1.6)
    put(env.scene, new THREE.PlaneGeometry(10, 10), basic({ map: T.moonTex(4), transparent: true, fog: false, depthWrite: false }), -14, 24, -90)
    glow(env.scene, '#f8f4e0', 30, -14, 24, -89.5, 0.4)
    ground(env, std({ map: T.rep(T.grassTex('#141c10', 22), 60, 60), roughness: 1 }), 300, -0.03)
  }
  const roadMap = T.rep(T.roadTex(space ? 'stripes' : 'highway', 4), 1, 40)
  put(env.scene, new THREE.PlaneGeometry(8, 400), std({ map: roadMap, roughness: 0.75, emissive: space ? '#222230' : '#000000' }), 0, 0, -120, -Math.PI / 2)
  if (!space) for (let i = 0; i < 10; i++) for (const s of [-1, 1]) lamp(env, s * 5.2, 6 - i * 16, { h: 6, arm: -s, color: '#7aff9a', intensity: i < 3 ? 22 : 0, light: i < 3, dist: 18, glow: 3 })
  if (space) {
    const traffic = new THREE.Group()
    env.scene.add(traffic)
    const list = [['truck', '#e0e0e4', -2.2, -30], ['sedan', '#f4f4f0', 2, -12], ['sedan', '#3a6ad8', -2, -60], ['truck', '#c84a2a', 2.2, -80]]
    for (const [type, col, x, z] of list) {
      const c = buildCar(type, col)
      c.position.set(x, 0, z)
      if (type === 'truck') c.scale.setScalar(0.85)
      traffic.add(c)
    }
    scroller(env, traffic, 7, -120, 14)
    const car = buildCar('convertible')
    env.props.add(car)
    env.car = car
    env.seats = car.userData.seats.map(([x, z]) => [x, z, car.userData.seatY])
    env.updaters.push((t) => {
      roadMap.offset.y = (t * 12) / 10
    })
    env.spots = [[-0.45, -0.1, 0.42], [0.45, -0.1, 0.42], [-2.6, 2], [2.6, 2]]
  } else env.spots = [[-0.8, 0], [0.8, 0], [0, -2]]
  return env
}

// ── 场景表 ─────────────────────────────────────────────────────────

/** key → { zh, build, variants }（工具层 shared 一份同样的表） */
export const SCENES = {
  fireWall: { zh: '火墙', build: buildFireWall },
  rainField: { zh: '雨夜草地 + 远处火墙', build: () => buildFireWall('field') },
  factory: { zh: '旧厂房火桶', build: buildFactory },
  park: { zh: '雾天公园', build: buildPark },
  void: { zh: '纯色空间', build: buildVoid },
  sea: { zh: '阴天海面', build: buildSea },
  beach: { zh: '海边沙滩', build: () => buildSea('beach') },
  moon: { zh: '月面雪地', build: buildMoon },
  stage: { zh: '红幕舞台', build: buildStage },
  courtyard: { zh: '夜晚庭院', build: buildCourtyard },
  garden: { zh: '夜晚花园', build: () => buildCourtyard('garden') },
  tightrope: { zh: '雾里走钢丝', build: buildTightrope },
  desert: { zh: '沙漠盐滩', build: buildDesert },
  ruins: { zh: '沙漠废墟', build: () => buildDesert('ruins') },
  meadow: { zh: '草地彩虹', build: buildMeadow },
  arches: { zh: '混凝土拱廊', build: buildArches },
  pool: { zh: '泳池派对', build: buildPool },
  yacht: { zh: '码头游艇', build: () => buildPool('yacht') },
  roof: { zh: '屋顶夜景', build: () => buildPool('roof') },
  bathroom: { zh: '瓷砖走廊（夜视）', build: buildBathroom },
  road: { zh: '黄昏公路 + 敞篷车', build: buildRoad },
  drive: { zh: '开车兜风', build: () => buildRoad('drive') },
  alley: { zh: '木板房小巷', build: buildAlley },
  fence: { zh: '铁丝网彩旗', build: buildFence },
  forest: { zh: '萤火虫森林', build: buildForest },
  nebula: { zh: '宇宙星云', build: buildNebula },
  nightRoad: { zh: '深夜公路', build: buildNightRoad },
  spaceRoad: { zh: '太空公路', build: () => buildNightRoad('space') }
}

const envCache = new Map()
/** 搭一个场景（同一个 key + variant 只搭一次） */
export function buildEnv(key, variant, ctx) {
  const k = SCENES[key] ? key : 'fireWall'
  const ck = `${k}|${variant || ''}`
  let env = envCache.get(ck)
  if (!env) {
    env = SCENES[k].build(variant || '')
    env.key = k
    env.variant = variant || ''
    if (ctx && ctx.envMap) {
      env.scene.environment = ctx.envMap
      // 夜景只要一点点环境反射（车漆、镜面地板有高光就行），白天的场景多一些
      env.scene.environmentIntensity = /^(dreamy|natural|airy|mute|cold)$/.test(env.grade) ? 0.45 : 0.14
    }
    envCache.set(ck, env)
  }
  return env
}
