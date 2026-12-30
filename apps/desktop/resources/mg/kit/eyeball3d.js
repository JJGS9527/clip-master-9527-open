/**
 * MGKit.eyeball3d —— 眼球模型零件（three.js，ES 模块，全部程序化建模，不读任何贴图文件）。
 * 三维动效 风格12「众目睽睽」（kit/eyefield3d.js）用它铺满整屏的眼球；单独用也行：
 *
 *   import * as THREE from 'three'
 *   import { createEyeballs, IRISES } from 'kb-mg://lib/mg/kit/eyeball3d.js'
 *   const eyes = createEyeballs(THREE, { count: 80, iris: 'mix' })
 *   scene.add(eyes.group)
 *   // 每帧：eyes.set(i, position, gazeDir(单位向量), radius, pupil 0.15..0.65, roll)；eyes.commit()
 *
 * 一颗眼球 = 三层，按实例批量画（几百颗也只有三次绘制）：
 *   ① 巩膜：球面去掉正前方一个圆（虹膜的位置），贴一张程序生成的贴图 —— 白里透粉、越往后越红，
 *      几十条血管从后面往虹膜方向长、边走边分叉变细，外加一层细毛细血管网和角膜缘的一圈灰影；材质带清漆，看起来是湿的。
 *   ② 虹膜：凹在洞里的一张圆片，贴图是放射状的纤维、瞳孔周围一圈琥珀色的领圈、外圈深色的角膜缘；
 *      瞳孔大小是每颗眼球自己的属性（着色器里把虹膜纹理往外挤，瞳孔放大时纤维被压扁，像真的一样）。
 *   ③ 角膜：前面鼓出来的一层透明球冠，只加反光（加色混合），环境光照出窗户一样的高光。
 * 眼球的「前方」是本地 +z，半径 1（实例矩阵里缩放）。
 */

/** 虹膜配色：[领圈（瞳孔周围）, 主色, 纤维亮色, 外圈深色] */
export const IRISES = {
  blue: { name: '灰蓝（领圈琥珀）', c: ['#b98a3e', '#5f7b86', '#b9ccd2', '#26343a'] },
  brown: { name: '深棕', c: ['#6b3d17', '#5a3418', '#a8743d', '#1d0f07'] },
  green: { name: '榛绿', c: ['#9a7a2c', '#5f7d43', '#b6c88a', '#22301a'] },
  gray: { name: '烟灰', c: ['#8d8576', '#6f777b', '#d0d6d8', '#2a2e31'] },
  amber: { name: '琥珀（狼眼）', c: ['#c47a14', '#c08a24', '#f2cf6e', '#4a2a06'] },
  red: { name: '血红（诡异）', c: ['#5a0e0e', '#8c1a1a', '#e0645a', '#250505'] }
}
/** mix 时轮着用的（不含 red） */
const MIX = ['blue', 'brown', 'green', 'gray', 'blue', 'amber', 'brown', 'blue']
/** 虹膜占的角度（从正前方算，弧度）：sin(0.55) ≈ 0.52，虹膜直径约为眼球的一半 */
export const IRIS_ANGLE = 0.55

const hash = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))

// ── 贴图 ─────────────────────────────────────────────────────────────

/**
 * 巩膜贴图：横轴 = 绕视线的方位角（0..2π），纵轴 = 离正前方的角度（IRIS_ANGLE..π）。
 * 和 SphereGeometry(thetaStart = IRIS_ANGLE) 再 rotateX(π/2) 的 UV 一一对应，所以血管直接按「从后往前」画竖线就行。
 */
function scleraCanvas(seed) {
  const W = 2048
  const H = 1024
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = H
  const g = cv.getContext('2d', { willReadFrequently: true })
  const A0 = IRIS_ANGLE
  const angOf = (y) => A0 + (y / H) * (Math.PI - A0)
  const yOf = (a) => ((a - A0) / (Math.PI - A0)) * H
  // 底色：靠近虹膜是带一点暖的白，往后越来越粉红；再叠一层低频斑驳
  const img = g.createImageData(W, H)
  const d = img.data
  const vn = (x, y, s) => {
    // 简单值噪声（双线性），横向首尾相接
    const xi = Math.floor(x)
    const yi = Math.floor(y)
    const fx = x - xi
    const fy = y - yi
    const w = Math.round(W / s)
    const h = (i, j) => hash(((i % w) + w) % w * 57.3 + j * 131.7 + seed * 7.1)
    const a = h(xi, yi) * (1 - fx) + h(xi + 1, yi) * fx
    const b = h(xi, yi + 1) * (1 - fx) + h(xi + 1, yi + 1) * fx
    return a * (1 - fy) + b * fy
  }
  for (let y = 0; y < H; y++) {
    const a = angOf(y)
    // 正面看得见的一半里，靠虹膜那圈几乎是白的，越往侧面越粉（参考图：中间白、轮廓一圈红）
    const back = Math.pow(clamp((a - 0.75) / (Math.PI * 0.62 - 0.75), 0, 1), 1.3)
    for (let x = 0; x < W; x++) {
      const n1 = vn(x / 64, y / 64, 64)
      const n2 = vn(x / 18, y / 18, 18)
      const m = n1 * 0.7 + n2 * 0.3
      const pink = clamp(back * 0.85 + (m - 0.5) * (0.12 + back * 0.3), 0, 1)
      const r = 238 - pink * 26
      const gg = 226 - pink * 92
      const b = 214 - pink * 100
      const k = (y * W + x) * 4
      d[k] = r
      d[k + 1] = gg
      d[k + 2] = b
      d[k + 3] = 255
    }
  }
  g.putImageData(img, 0, 0)
  // 角膜缘：虹膜外面一圈很窄的灰青色阴影（眼球看起来有深度的关键）
  const lim = g.createLinearGradient(0, 0, 0, yOf(A0 + 0.16))
  lim.addColorStop(0, 'rgba(70,78,84,0.55)')
  lim.addColorStop(0.35, 'rgba(120,120,122,0.22)')
  lim.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = lim
  g.fillRect(0, 0, W, yOf(A0 + 0.16))
  // 血管：从后面往前长，边走边摆、分叉、变细
  const line = (pts, w, col) => {
    g.strokeStyle = col
    g.lineWidth = w
    g.lineCap = 'round'
    g.lineJoin = 'round'
    g.beginPath()
    for (let i = 0; i < pts.length; i++) {
      const [x, y] = pts[i]
      if (i && Math.abs(x - pts[i - 1][0]) > W / 2) {
        g.stroke()
        g.beginPath()
        g.moveTo(x, y)
      } else if (i) g.lineTo(x, y)
      else g.moveTo(x, y)
    }
    g.stroke()
  }
  let rs = seed * 13.7
  const rnd = () => hash((rs += 1.618))
  const vein = (x, y, w, depth, dir) => {
    const pts = [[x, y]]
    let cx = x
    let cy = y
    let ang = dir
    let width = w
    const steps = 30 + Math.floor(rnd() * 40)
    for (let s = 0; s < steps && cy > yOf(A0 + 0.04); s++) {
      ang += (rnd() - 0.5) * 0.7
      // 总体往上（往虹膜方向）走
      ang = ang * 0.85 + -Math.PI / 2 * 0.15
      const step = 9 + rnd() * 10
      cx = (cx + Math.cos(ang) * step * 1.6 + W) % W
      cy += Math.sin(ang) * step
      pts.push([cx, cy])
      width *= 0.985
      if (depth < 3 && rnd() < 0.09) vein(cx, cy, width * 0.62, depth + 1, ang + (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 0.7))
    }
    // 越靠近虹膜越淡
    const fade = clamp((cy - yOf(A0)) / (H * 0.35), 0.25, 1)
    line(pts, width * 2.2, `rgba(205,70,60,${0.18 * fade})`)
    line(pts, width, `rgba(160,26,22,${(0.82 - depth * 0.12) * fade})`)
  }
  for (let i = 0; i < 70; i++) vein(rnd() * W, H * (0.62 + rnd() * 0.38), 3.2 + rnd() * 2.6, 0, -Math.PI / 2 + (rnd() - 0.5) * 0.8)
  // 毛细血管网：很多很短很淡的折线
  for (let i = 0; i < 900; i++) {
    let x = rnd() * W
    let y = yOf(A0 + 0.12) + rnd() * (H - yOf(A0 + 0.12))
    const pts = [[x, y]]
    let ang = rnd() * Math.PI * 2
    for (let s = 0; s < 5; s++) {
      ang += (rnd() - 0.5) * 1.6
      x = (x + Math.cos(ang) * 7 + W) % W
      y += Math.sin(ang) * 5
      pts.push([x, y])
    }
    // 毛细血管也是越靠后越密越红
    const k = clamp((y - yOf(A0 + 0.12)) / (H * 0.45), 0.15, 1)
    line(pts, 0.8 + rnd() * 0.8, `rgba(185,45,40,${(0.12 + rnd() * 0.25) * k})`)
  }
  return cv
}

/** 虹膜图集：2048×1024，一行 4 格、两行 → 8 种配色（IRISES 的顺序）；每格是一张以圆心为中心的虹膜 */
const IRIS_ORDER = Object.keys(IRISES)
function irisAtlas() {
  const S = 512
  const cv = document.createElement('canvas')
  cv.width = S * 4
  cv.height = S * 2
  const g = cv.getContext('2d', { willReadFrequently: true })
  IRIS_ORDER.forEach((id, k) => {
    const [collar, base, fiber, rim] = IRISES[id].c
    const ox = (k % 4) * S + S / 2
    const oy = Math.floor(k / 4) * S + S / 2
    const R = S * 0.5
    g.save()
    g.beginPath()
    g.arc(ox, oy, R, 0, Math.PI * 2)
    g.clip()
    // 底：领圈 → 主色 → 外圈深色
    const rg = g.createRadialGradient(ox, oy, R * 0.2, ox, oy, R)
    rg.addColorStop(0, collar)
    rg.addColorStop(0.3, collar)
    rg.addColorStop(0.42, base)
    rg.addColorStop(0.84, base)
    rg.addColorStop(0.93, rim)
    rg.addColorStop(1, rim)
    g.fillStyle = rg
    g.fillRect(ox - R, oy - R, S, S)
    // 放射纤维（亮）和纤维缝（暗）
    for (let i = 0; i < 1500; i++) {
      const a = hash(i * 1.37 + k * 9.1) * Math.PI * 2
      const r0 = R * (0.22 + hash(i * 2.11 + k) * 0.16)
      const r1 = R * (0.55 + hash(i * 3.7 + k) * 0.38)
      const wob = (hash(i * 5.3) - 0.5) * 0.08
      const light = hash(i * 7.9 + k) > 0.42
      g.strokeStyle = light ? fiber : rim
      g.globalAlpha = light ? 0.1 + hash(i * 4.4) * 0.22 : 0.08 + hash(i * 6.6) * 0.16
      g.lineWidth = 0.6 + hash(i * 8.8) * 1.6
      g.beginPath()
      g.moveTo(ox + Math.cos(a) * r0, oy + Math.sin(a) * r0)
      g.quadraticCurveTo(ox + Math.cos(a + wob) * (r0 + r1) * 0.5, oy + Math.sin(a + wob) * (r0 + r1) * 0.5, ox + Math.cos(a + wob * 2) * r1, oy + Math.sin(a + wob * 2) * r1)
      g.stroke()
    }
    // 隐窝：外圈一些深色的小坑
    for (let i = 0; i < 70; i++) {
      const a = hash(i * 3.3 + k * 2.2) * Math.PI * 2
      const r = R * (0.48 + hash(i * 1.9 + k) * 0.36)
      g.globalAlpha = 0.18 + hash(i * 2.7) * 0.22
      g.fillStyle = rim
      g.beginPath()
      g.ellipse(ox + Math.cos(a) * r, oy + Math.sin(a) * r, R * (0.015 + hash(i) * 0.03), R * (0.008 + hash(i * 1.3) * 0.012), a, 0, Math.PI * 2)
      g.fill()
    }
    // 领圈：瞳孔外面一圈锯齿状的亮带
    g.globalAlpha = 0.55
    g.strokeStyle = fiber
    g.lineWidth = R * 0.018
    g.beginPath()
    for (let i = 0; i <= 120; i++) {
      const a = (i / 120) * Math.PI * 2
      const r = R * (0.42 + (i % 2 ? 0.03 : -0.02) + (hash(i + k * 3) - 0.5) * 0.03)
      const x = ox + Math.cos(a) * r
      const y = oy + Math.sin(a) * r
      if (i) g.lineTo(x, y)
      else g.moveTo(x, y)
    }
    g.stroke()
    // 瞳孔边的一圈深色（瞳孔领）
    g.globalAlpha = 0.85
    const pr = g.createRadialGradient(ox, oy, R * 0.2, ox, oy, R * 0.27)
    pr.addColorStop(0, 'rgba(10,8,6,1)')
    pr.addColorStop(1, 'rgba(10,8,6,0)')
    g.fillStyle = pr
    g.fillRect(ox - R, oy - R, S, S)
    g.restore()
    g.globalAlpha = 1
  })
  return cv
}

// ── 批量眼球 ─────────────────────────────────────────────────────────

/**
 * 建一批眼球（三层各一个 InstancedMesh）。
 * opts: { count, iris: 'mix' | IRISES 的 id, seed, segments }
 * 返回 { group, set(i, pos, dir, radius, pupil, roll), commit(), irisOf(i) }
 */
export function createEyeballs(THREE, opts = {}) {
  const N = Math.max(1, opts.count ?? 60)
  const seed = opts.seed ?? 3
  const segs = opts.segments ?? 64
  const A = IRIS_ANGLE
  const group = new THREE.Group()

  // ① 巩膜：前面开个洞的球
  const scleraTex = new THREE.CanvasTexture(scleraCanvas(seed))
  scleraTex.colorSpace = THREE.SRGBColorSpace
  scleraTex.anisotropy = 8
  scleraTex.wrapS = THREE.RepeatWrapping
  const scleraGeo = new THREE.SphereGeometry(1, segs, Math.round(segs * 0.6), 0, Math.PI * 2, A, Math.PI - A)
  scleraGeo.rotateX(Math.PI / 2)
  // 湿润的眼球：底层偏哑光（像皮肉），上面一层清漆出锐利的高光
  const scleraMat = new THREE.MeshPhysicalMaterial({ map: scleraTex, roughness: 0.55, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06 })
  const sclera = new THREE.InstancedMesh(scleraGeo, scleraMat, N)

  // ② 虹膜：洞里的一张圆片，瞳孔在着色器里按实例属性 aPupil 挖出来
  const rI = Math.sin(A)
  const irisGeo = new THREE.CircleGeometry(rI, segs)
  irisGeo.translate(0, 0, Math.cos(A) - 0.012)
  const pupilAttr = new THREE.InstancedBufferAttribute(new Float32Array(N).fill(0.35), 1)
  const irisIdx = new Float32Array(N)
  const pick = opts.iris && opts.iris !== 'mix' && IRISES[opts.iris] ? IRIS_ORDER.indexOf(opts.iris) : -1
  for (let i = 0; i < N; i++) irisIdx[i] = pick >= 0 ? pick : IRIS_ORDER.indexOf(MIX[Math.floor(hash(i * 3.17 + seed) * MIX.length)])
  irisGeo.setAttribute('aPupil', pupilAttr)
  irisGeo.setAttribute('aIris', new THREE.InstancedBufferAttribute(irisIdx, 1))
  const atlas = new THREE.CanvasTexture(irisAtlas())
  atlas.colorSpace = THREE.SRGBColorSpace
  atlas.anisotropy = 8
  const irisMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0 })
  irisMat.onBeforeCompile = (sh) => {
    sh.uniforms.uAtlas = { value: atlas }
    sh.uniforms.uRI = { value: rI }
    sh.vertexShader =
      'attribute float aPupil;\nattribute float aIris;\nvarying float vPupil;\nvarying float vIris;\nvarying vec2 vIrisUv;\nuniform float uRI;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vPupil = aPupil;\n  vIris = aIris;\n  vIrisUv = position.xy / uRI;')
    sh.fragmentShader =
      'uniform sampler2D uAtlas;\nvarying float vPupil;\nvarying float vIris;\nvarying vec2 vIrisUv;\n' +
      sh.fragmentShader.replace(
        '#include <map_fragment>',
        [
          '#include <map_fragment>',
          '  float ir = length(vIrisUv);',
          // 瞳孔外的虹膜：把纹理的 0.22..1 拉到 vPupil..1（瞳孔放大时纤维被压扁）
          '  float tr = 0.22 + clamp((ir - vPupil) / max(0.05, 1.0 - vPupil), 0.0, 1.0) * 0.78;',
          '  vec2 dir = ir > 0.0001 ? vIrisUv / ir : vec2(0.0);',
          // 配色序号先四舍五入成整数再拆行列：插值出来的 4.0 可能是 3.99999，直接 mod / floor 会有一半像素落进别的格子（琥珀、血红那两种出摩尔纹、闪）
          '  float irisId = floor(vIris + 0.5);',
          '  float irisRow = floor((irisId + 0.5) / 4.0);',
          '  vec2 cell = vec2(irisId - irisRow * 4.0, irisRow);',
          '  vec2 auv = (cell + 0.5 + dir * tr * 0.5 * 0.985) / vec2(4.0, 2.0);',
          '  auv.y = 1.0 - auv.y;',
          '  vec3 irisCol = texture2D(uAtlas, auv).rgb;',
          '  float pup = 1.0 - smoothstep(vPupil - 0.02, vPupil + 0.012, ir);',
          '  diffuseColor.rgb = mix(irisCol, vec3(0.008, 0.006, 0.006), pup);'
        ].join('\n')
      )
  }
  const iris = new THREE.InstancedMesh(irisGeo, irisMat, N)

  // ③ 角膜：鼓出来的透明球冠，只加反光
  const Rc = 0.78
  const ac = Math.asin(clamp(rI / Rc, 0, 1))
  const z0 = Math.cos(A) - Rc * Math.cos(ac)
  const corneaGeo = new THREE.SphereGeometry(Rc, segs, 16, 0, Math.PI * 2, 0, ac)
  corneaGeo.rotateX(Math.PI / 2)
  corneaGeo.translate(0, 0, z0)
  const corneaMat = new THREE.MeshPhysicalMaterial({
    color: 0x000000,
    roughness: 0.03,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    envMapIntensity: 1.4,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  })
  const cornea = new THREE.InstancedMesh(corneaGeo, corneaMat, N)

  for (const m of [sclera, iris, cornea]) {
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    m.frustumCulled = false
    group.add(m)
  }
  cornea.renderOrder = 2
  // 每颗巩膜一点点色差（有的更粉、有的更白）
  sclera.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3)
  const tint = new THREE.Color()
  for (let i = 0; i < N; i++) {
    const h = hash(i * 5.71 + seed)
    tint.setRGB(1, 0.94 + h * 0.06, 0.92 + h * 0.08)
    sclera.setColorAt(i, tint)
  }

  const m4 = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const qr = new THREE.Quaternion()
  const s3 = new THREE.Vector3()
  const Z = new THREE.Vector3(0, 0, 1)
  const AXZ = new THREE.Vector3(0, 0, 1)
  /** 摆一颗眼球：pos 世界坐标、dir 视线（单位向量）、radius 半径、pupil 瞳孔（占虹膜半径的比例）、roll 绕视线转多少（让每颗的血管不一样） */
  function set(i, pos, dir, radius, pupil, roll = 0) {
    q.setFromUnitVectors(Z, dir)
    qr.setFromAxisAngle(AXZ, roll)
    q.multiply(qr)
    s3.set(radius, radius, radius)
    m4.compose(pos, q, s3)
    sclera.setMatrixAt(i, m4)
    iris.setMatrixAt(i, m4)
    cornea.setMatrixAt(i, m4)
    pupilAttr.array[i] = clamp(pupil, 0.12, 0.7)
  }
  function commit() {
    sclera.instanceMatrix.needsUpdate = true
    iris.instanceMatrix.needsUpdate = true
    cornea.instanceMatrix.needsUpdate = true
    pupilAttr.needsUpdate = true
    if (sclera.instanceColor) sclera.instanceColor.needsUpdate = true
  }
  return { group, set, commit, count: N, irisOf: (i) => IRIS_ORDER[irisIdx[i]], meshes: { sclera, iris, cornea }, textures: { sclera: scleraTex, iris: atlas } }
}
