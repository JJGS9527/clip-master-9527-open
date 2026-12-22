/**
 * MGKit.solar3d —— 三维太阳系科普（three.js，ES 模块）：真实贴图的太阳和八大行星、轨道、小行星带、按真实比例的大小对比，
 * 一条连续的镜头按「镜头表」在天体之间飞来飞去，每个镜头配一层 HUD（名字、数据卡、数字滚动、表面标注、进度点）。
 * 三维动效 风格1「星际科普」（编排工具）生成的 MG 场景就是它；也可以手写场景直接用。
 *
 *   <canvas id="gl"></canvas><div id="ui"></div>
 *   <script src="kb-mg://lib/gsap/dist/gsap.min.js"></script>
 *   <script type="module">
 *     import { createSolarShow } from 'kb-mg://lib/mg/kit/solar3d.js'
 *     await createSolarShow({ canvas: '#gl', ui: '#ui', shots: MG.params.shots, accent: '#6fe7ff' })
 *   </script>
 *
 * 镜头（shots，按时间先后；at 秒，下一个镜头的 at 就是这个镜头的结尾）：
 *   { type: 'intro',    at, title, sub, kicker, chips: [{ body: 'sun', label, value }] }      开场：星空里推近太阳 + 大标题
 *   { type: 'sun',      at, big: { value, unit, label }, stats: [...] }                        太阳特写
 *   { type: 'overview', at, title, groups: true }                                              俯瞰：轨道一圈圈画出来、行星挂名字
 *   { type: 'planet',   at, body: 'mars', big, bigAt, stats, callout: { text, lat, lon }, tag } 飞到一颗行星（没写的数据用内置的；bigAt = 大数字出现的绝对秒，数据卡先收走）
 *   { type: 'belt',     at, title, big, angle }                                                穿过小行星带（angle = 镜头在带上的起始方位，弧度）
 *   { type: 'compare',  at, title, notes: [{ text, x, sub, at: 0..1 | atSec }] }               按真实比例排成一排比大小
 *   { type: 'outro',    at, title, sub }                                                       拉远收尾 + 一排行星小图标
 *   { type: 'fact',     at, body?, title, text }                                               一句重点（镜头停在上一个天体上）
 * 天体：sun mercury venus earth moon mars jupiter saturn uranus neptune
 * 贴图：kb-mg://lib/mg/assets/planets/（Solar System Scope，CC BY 4.0，基于 NASA 数据，见同目录 README.txt）
 * 画面下沿 20% 留给字幕（时间线上的配音字幕），HUD 不往那里放。
 */
import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

const TEX = 'kb-mg://lib/mg/assets/planets/'
const DEG = Math.PI / 180
/** 小行星带的中线半径（画面单位，火星轨道 24、木星 37） */
const BELT_R = 30.5

/**
 * 天体资料（数值来源：NASA Planetary Fact Sheet；卫星数按 Sky & Telescope 2025 年 11 月的统计）。
 * r / orbit 是画面里用的尺寸（压缩过，好看）；km 是真实直径，比大小那一场按它排。
 */
export const BODIES = {
  sun: {
    cn: '太阳', en: 'THE SUN', tex: 'sun.jpg', r: 5, orbit: 0, km: 1392700, spin: 0.05, tilt: 7.25, tag: '恒星', glow: '#ffb347',
    stats: [['直径', '139.3', '万 km'], ['表面温度', '5500', '°C'], ['年龄', '46', '亿年'], ['光到地球', '8分20', '秒']], big: { value: '99.86', unit: '%', label: '占太阳系总质量' }
  },
  mercury: {
    cn: '水星', en: 'MERCURY', tex: 'mercury.jpg', r: 0.45, orbit: 11, km: 4879, spin: 0.05, tilt: 0.03, tag: '岩石行星', glow: '#b9b2a6', a0: 0.6,
    stats: [['直径', '4879', 'km'], ['距太阳', '0.58', '亿 km'], ['自转一圈', '58.6', '天'], ['公转一圈', '88', '天']], big: { value: '430', unit: '°C', label: '白天，夜里 -180°C' }
  },
  venus: {
    cn: '金星', en: 'VENUS', tex: 'venus.jpg', r: 0.85, orbit: 15, km: 12104, spin: -0.03, tilt: 177.4, tag: '岩石行星', glow: '#f3d29a', a0: 2.1,
    stats: [['直径', '12104', 'km'], ['距太阳', '1.08', '亿 km'], ['自转一圈', '243', '天'], ['公转一圈', '225', '天']], big: { value: '464', unit: '°C', label: '太阳系最热的行星表面' }
  },
  earth: {
    cn: '地球', en: 'EARTH', tex: 'earth.jpg', night: 'earth-night.jpg', clouds: 'earth-clouds.jpg', r: 0.9, orbit: 19.5, km: 12742, spin: 0.12, tilt: 23.4, tag: '岩石行星', glow: '#6fb6ff', a0: 3.9,
    stats: [['直径', '12742', 'km'], ['距太阳', '1.5', '亿 km'], ['自转一圈', '23.9', '小时'], ['卫星', '1', '颗']], big: { value: '71', unit: '%', label: '表面被海洋覆盖' }
  },
  moon: {
    cn: '月球', en: 'THE MOON', tex: 'moon.jpg', r: 0.25, orbit: 2.4, km: 3475, spin: 0.05, tilt: 6.7, tag: '卫星', glow: '#c9c9c9', parent: 'earth',
    stats: [['直径', '3475', 'km'], ['距地球', '38.4', '万 km'], ['公转一圈', '27.3', '天']], big: { value: '1.3', unit: '秒', label: '月光到地球' }
  },
  mars: {
    cn: '火星', en: 'MARS', tex: 'mars.jpg', r: 0.6, orbit: 24, km: 6779, spin: 0.11, tilt: 25.2, tag: '岩石行星', glow: '#ff8a5c', a0: 5.2,
    stats: [['直径', '6779', 'km'], ['距太阳', '2.28', '亿 km'], ['自转一圈', '24.6', '小时'], ['卫星', '2', '颗']], big: { value: '21.9', unit: 'km', label: '奥林帕斯山的高度' },
    callout: { text: '奥林帕斯山', lat: 18.6, lon: -133.8 }
  },
  jupiter: {
    cn: '木星', en: 'JUPITER', tex: 'jupiter.jpg', r: 2.6, orbit: 37, km: 139820, spin: 0.2, tilt: 3.1, tag: '气态巨行星', glow: '#e6c49a', a0: 1.2,
    stats: [['直径', '13.98', '万 km'], ['距太阳', '7.78', '亿 km'], ['自转一圈', '9.9', '小时'], ['卫星', '97', '颗']], big: { value: '1321', unit: '个', label: '地球才能装满它' },
    callout: { text: '大红斑', lat: -19.5, lon: -48 }
  },
  saturn: {
    cn: '土星', en: 'SATURN', tex: 'saturn.jpg', ring: 'saturn-ring.png', r: 2.2, orbit: 47, km: 116460, spin: 0.18, tilt: 26.7, tag: '气态巨行星', glow: '#ead8a6', a0: 2.8,
    stats: [['直径', '11.6', '万 km'], ['距太阳', '14.3', '亿 km'], ['公转一圈', '29.4', '年'], ['卫星', '274', '颗']], big: { value: '0.69', unit: 'g/cm³', label: '密度比水还小' }
  },
  uranus: {
    cn: '天王星', en: 'URANUS', tex: 'uranus.jpg', r: 1.5, orbit: 56, km: 50724, spin: -0.12, tilt: 97.8, tag: '冰巨星', glow: '#9fe6ef', a0: 4.4,
    stats: [['直径', '5.07', '万 km'], ['距太阳', '28.7', '亿 km'], ['公转一圈', '84', '年'], ['卫星', '29', '颗']], big: { value: '98', unit: '°', label: '躺着自转的倾角' }
  },
  neptune: {
    cn: '海王星', en: 'NEPTUNE', tex: 'neptune.jpg', r: 1.45, orbit: 64, km: 49244, spin: 0.14, tilt: 28.3, tag: '冰巨星', glow: '#6f8dff', a0: 0.2,
    stats: [['直径', '4.92', '万 km'], ['距太阳', '45', '亿 km'], ['公转一圈', '165', '年'], ['卫星', '16', '颗']], big: { value: '2100', unit: 'km/h', label: '太阳系最快的风' }
  }
}
export const PLANETS = ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune']

// ── 小工具 ─────────────────────────────────────────────────────────────

const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const c01 = (v) => clamp(v, 0, 1)
const ease = (x) => { const t = c01(x); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2 }
const easeOut = (x) => 1 - Math.pow(1 - c01(x), 3)
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const $q = (s, root = document) => (typeof s === 'string' ? root.querySelector(s) : s)

/**
 * 球面上 (纬, 经) → 模型本地坐标（three 的 SphereGeometry：u = 0 在 -X，经度 0 在 +X）。
 * 经度按贴图算：贴图左边沿 = -180°、正中 = 0°（火星贴图就是标准经度；木星的大红斑在贴图 x≈37% 处，约 -48°）
 */
function latLonLocal(lat, lon, r) {
  const phi = ((lon + 180) / 360) * Math.PI * 2
  const c = Math.cos(lat * DEG)
  return new THREE.Vector3(-Math.cos(phi) * c * r, Math.sin(lat * DEG) * r, Math.sin(phi) * c * r)
}

// ── 着色器 ─────────────────────────────────────────────────────────────

const PLANET_VS = /* glsl */ `
varying vec3 vN; varying vec3 vW; varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`
/** 行星：柔和的晨昏线 + 夜面灯光（地球）+ 边缘大气 */
const PLANET_FS = /* glsl */ `
uniform sampler2D map; uniform sampler2D nightMap; uniform float hasNight;
uniform vec3 sunPos; uniform vec3 atmo; uniform float ambient; uniform float gain;
varying vec3 vN; varying vec3 vW; varying vec2 vUv;
void main() {
  vec3 n = normalize(vN);
  vec3 L = normalize(sunPos - vW);
  float d = dot(n, L);
  float lit = smoothstep(-0.12, 0.42, d);
  vec3 col = texture2D(map, vUv).rgb;
  vec3 c = col * (ambient + lit * 1.0) * gain;
  if (hasNight > 0.5) c += texture2D(nightMap, vUv).rgb * vec3(1.0, 0.82, 0.55) * 1.4 * (1.0 - smoothstep(-0.3, 0.1, d));
  vec3 V = normalize(cameraPosition - vW);
  float rim = pow(1.0 - max(dot(n, V), 0.0), 3.0);
  c += atmo * rim * (0.15 + 0.85 * lit);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
const CLOUD_FS = /* glsl */ `
uniform sampler2D map; uniform vec3 sunPos; uniform float drift;
varying vec3 vN; varying vec3 vW; varying vec2 vUv;
void main() {
  vec3 n = normalize(vN);
  float lit = smoothstep(-0.1, 0.4, dot(n, normalize(sunPos - vW)));
  float a = texture2D(map, vUv + vec2(drift, 0.0)).r;
  gl_FragColor = vec4(vec3(1.0) * (0.05 + lit), a * 0.85 * (0.25 + 0.75 * lit));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
const SUN_FS = /* glsl */ `
uniform sampler2D map; uniform float t; uniform float bright;
varying vec3 vN; varying vec3 vW; varying vec2 vUv;
void main() {
  vec3 V = normalize(cameraPosition - vW);
  float mu = max(dot(normalize(vN), V), 0.0);
  vec3 a = texture2D(map, vUv + vec2(t * 0.004, 0.0)).rgb;
  vec3 b = texture2D(map, vUv * 1.7 + vec2(-t * 0.006, t * 0.002)).rgb;
  vec3 c = mix(a, b, 0.35) * vec3(1.45, 1.12, 0.8) * bright;
  c *= 0.6 + 0.4 * pow(mu, 0.45);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
/**
 * 外面一层背面球：辉光（大气 / 日冕）。按视线离球心的距离算：贴着天体边缘最亮，到外球边缘衰减到 0
 * （inner = 天体半径，outer = 辉光球半径；天体本身挡住的部分走深度测试）
 */
const HALO_VS = /* glsl */ `
varying vec3 vN; varying vec3 vW; varying vec3 vC;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vC = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`
const HALO_FS = /* glsl */ `
uniform vec3 color; uniform float power; uniform float strength; uniform vec3 sunPos; uniform float sunLit; uniform float inner; uniform float outer;
varying vec3 vN; varying vec3 vW; varying vec3 vC;
void main() {
  vec3 dir = normalize(vW - cameraPosition);
  vec3 oc = vC - cameraPosition;
  float d = length(oc - dir * dot(oc, dir));
  float f = pow(clamp((outer - d) / (outer - inner), 0.0, 1.0), power) * strength;
  // 受光的一侧亮（行星大气）；日冕 sunLit = 0 不分方向
  float lit = 1.0;
  if (sunLit > 0.5 && d > 1e-4) {
    vec3 side = -(oc - dir * dot(oc, dir)) / d;
    lit = 0.15 + 0.85 * smoothstep(-0.35, 0.55, dot(side, normalize(sunPos - vC)));
  }
  gl_FragColor = vec4(color * f * lit, f * lit);
}`
const RING_VS = /* glsl */ `
varying vec3 vW; varying float vR;
uniform float inner; uniform float outer;
void main() { vR = (length(position.xy) - inner) / (outer - inner); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`
const RING_FS = /* glsl */ `
uniform sampler2D map; uniform vec3 sunPos; uniform vec3 planetPos; uniform float planetR;
varying vec3 vW; varying float vR;
void main() {
  vec4 s = texture2D(map, vec2(clamp(vR, 0.0, 1.0), 0.5));
  // 土星挡住太阳的那一块环在阴影里
  vec3 dir = normalize(sunPos - vW);
  vec3 oc = vW - planetPos;
  float b = dot(oc, dir);
  float c = dot(oc, oc) - planetR * planetR;
  float shadow = (b < 0.0 && b * b - c > 0.0) ? 0.18 : 1.0;
  gl_FragColor = vec4(s.rgb * 1.15 * shadow, s.a * 0.95);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

// ── 场景 ───────────────────────────────────────────────────────────────

/**
 * 建好整个太阳系：返回 { scene, bodies, sunPos, update(t) }。
 * texture(url) 是异步读图（都读完了 createSolarShow 才开始出帧）。
 */
async function buildSystem(load, rnd, opts) {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#020309')
  const sunPos = new THREE.Vector3(0, 0, 0)
  const sky = new THREE.Mesh(new THREE.SphereGeometry(700, 48, 24), new THREE.MeshBasicMaterial({ map: await load('stars.jpg'), side: THREE.BackSide, color: new THREE.Color(0.55, 0.58, 0.7), depthWrite: false }))
  scene.add(sky)
  // 近处的星点（视差）
  {
    const N = 1800, pos = new Float32Array(N * 3)
    for (let i = 0; i < N; i++) {
      const u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, rr = 180 + rnd() * 300
      pos.set([Math.sqrt(1 - u * u) * Math.cos(th) * rr, u * rr * 0.6, Math.sqrt(1 - u * u) * Math.sin(th) * rr], i * 3)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    scene.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 1.1, color: 0xc9d4ff, transparent: true, opacity: 0.75, sizeAttenuation: true, depthWrite: false })))
  }
  scene.add(new THREE.AmbientLight(0xffffff, 0.12))
  const point = new THREE.PointLight(0xfff1dc, 3.2, 0, 0)
  scene.add(point)

  const bodies = {}
  const planetMat = async (b) => {
    const map = await load(b.tex)
    const night = b.night ? await load(b.night) : map
    return new THREE.ShaderMaterial({
      uniforms: { map: { value: map }, nightMap: { value: night }, hasNight: { value: b.night ? 1 : 0 }, sunPos: { value: sunPos }, atmo: { value: new THREE.Color(b.glow).multiplyScalar(0.55) }, ambient: { value: 0.06 }, gain: { value: 1 } },
      vertexShader: PLANET_VS,
      fragmentShader: PLANET_FS
    })
  }
  const halo = (r0, r, color, power, strength, sunLit) =>
    new THREE.Mesh(
      new THREE.SphereGeometry(r, 48, 24),
      new THREE.ShaderMaterial({
        uniforms: { color: { value: new THREE.Color(color) }, power: { value: power }, strength: { value: strength }, sunPos: { value: sunPos }, sunLit: { value: sunLit }, inner: { value: r0 }, outer: { value: r } },
        vertexShader: HALO_VS,
        fragmentShader: HALO_FS,
        side: THREE.BackSide,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    )

  for (const id of ['sun', ...PLANETS, 'moon']) {
    const b = BODIES[id]
    const orbitGroup = new THREE.Group() // 公转位置
    const tiltGroup = new THREE.Group() // 自转轴倾斜
    tiltGroup.rotation.z = b.tilt * DEG
    orbitGroup.add(tiltGroup)
    let mesh
    if (id === 'sun') {
      mesh = new THREE.Mesh(new THREE.SphereGeometry(b.r, 96, 48), new THREE.ShaderMaterial({ uniforms: { map: { value: await load(b.tex) }, t: { value: 0 }, bright: { value: 1 } }, vertexShader: PLANET_VS, fragmentShader: SUN_FS }))
      tiltGroup.add(mesh)
      orbitGroup.add(halo(b.r, b.r * 1.3, '#ffb347', 1.8, 0.8, 0))
      orbitGroup.add(halo(b.r, b.r * 2.6, '#ff7a2c', 3.0, 0.45, 0))
    } else {
      mesh = new THREE.Mesh(new THREE.SphereGeometry(b.r, 96, 48), await planetMat(b))
      tiltGroup.add(mesh)
      if (b.clouds) {
        const cl = new THREE.Mesh(new THREE.SphereGeometry(b.r * 1.012, 96, 48), new THREE.ShaderMaterial({ uniforms: { map: { value: await load(b.clouds) }, sunPos: { value: sunPos }, drift: { value: 0 } }, vertexShader: PLANET_VS, fragmentShader: CLOUD_FS, transparent: true, depthWrite: false }))
        mesh.add(cl)
        mesh.userData.clouds = cl
      }
      if (['earth', 'venus', 'uranus', 'neptune', 'jupiter', 'saturn', 'mars'].includes(id)) {
        const strong = id === 'earth' || id === 'venus' || id === 'neptune' || id === 'uranus'
        tiltGroup.add(halo(b.r, b.r * (strong ? 1.1 : 1.06), b.glow, strong ? 1.6 : 2.2, strong ? 0.75 : 0.4, 1))
      }
      if (b.ring) {
        const inner = b.r * 1.24, outer = b.r * 2.27
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(inner, outer, 160, 1),
          new THREE.ShaderMaterial({
            uniforms: { map: { value: await load(b.ring) }, sunPos: { value: sunPos }, planetPos: { value: new THREE.Vector3() }, planetR: { value: b.r }, inner: { value: inner }, outer: { value: outer } },
            vertexShader: RING_VS,
            fragmentShader: RING_FS,
            side: THREE.DoubleSide,
            transparent: true,
            depthWrite: false
          })
        )
        ring.rotation.x = -Math.PI / 2
        tiltGroup.add(ring)
        mesh.userData.ring = ring
      }
    }
    // 轨道线
    let orbitLine = null
    if (b.orbit && !b.parent) {
      const pts = []
      for (let i = 0; i <= 256; i++) {
        const a = (i / 256) * Math.PI * 2
        pts.push(new THREE.Vector3(Math.cos(a) * b.orbit, 0, Math.sin(a) * b.orbit))
      }
      orbitLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x8fa3d9, transparent: true, opacity: 0.3, depthWrite: false }))
      scene.add(orbitLine)
    }
    if (b.parent) bodies[b.parent].orbitGroup.add(orbitGroup)
    else scene.add(orbitGroup)
    bodies[id] = { id, data: b, orbitGroup, tiltGroup, mesh, orbitLine, spinOffset: 0, w: b.orbit ? 0.55 / Math.pow(b.orbit, 1.1) : 0 }
  }

  // 小行星带（火星和木星之间）：几千块不规则的石头
  const belt = await (async () => {
    const N = 3200
    // 圆滑的土豆形：顶点按位置做确定的起伏（同一个位置的顶点挪得一样，合并后不裂缝），再用月面贴图
    const geo = mergeVertices(new THREE.IcosahedronGeometry(1, 2), 1e-4)
    const p = geo.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
      const k = 1 + 0.22 * Math.sin(x * 3.1 + y * 1.7) * Math.cos(z * 2.3 - x) + 0.1 * Math.sin(y * 7.3 + z * 5.1)
      p.setXYZ(i, x * k, y * k, z * k)
    }
    geo.computeVertexNormals()
    const mat = new THREE.MeshStandardMaterial({ map: await load('moon.jpg'), color: 0xb8ab9a, roughness: 1, metalness: 0 })
    const inst = new THREE.InstancedMesh(geo, mat, N)
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), v = new THREE.Vector3()
    const seeds = []
    const tint = new THREE.Color()
    for (let i = 0; i < N; i++) {
      // 火星（24）和木星（37）之间，偏向中间
      const r = BELT_R + (rnd() + rnd() + rnd() - 1.5) * 1.9
      const a = rnd() * Math.PI * 2
      const y = (rnd() - 0.5) * 1.2
      const sc = 0.025 + Math.pow(rnd(), 4) * 0.2
      seeds.push({ r, a, y, sc })
      v.set(Math.cos(a) * r, y, Math.sin(a) * r)
      e.set(rnd() * 6, rnd() * 6, rnd() * 6)
      q.setFromEuler(e)
      s.set(sc * (0.8 + rnd() * 0.5), sc * (0.55 + rnd() * 0.35), sc * (0.8 + rnd() * 0.4))
      inst.setMatrixAt(i, m.compose(v, q, s))
      inst.setColorAt(i, tint.setHSL(0.07 + rnd() * 0.05, 0.12 + rnd() * 0.15, 0.45 + rnd() * 0.3))
    }
    scene.add(inst)
    const group = { inst, seeds, angle: 0 }
    return group
  })()

  const update = (t) => {
    for (const id of Object.keys(bodies)) {
      const o = bodies[id]
      const b = o.data
      if (b.orbit) {
        const a = (o.phase ?? b.a0 ?? 0) + o.w * t * (b.parent ? 0.35 : 1)
        o.orbitGroup.position.set(Math.cos(a) * b.orbit, 0, -Math.sin(a) * b.orbit)
      }
      o.mesh.rotation.y = o.spinOffset + t * b.spin
      if (o.mesh.userData.clouds) o.mesh.userData.clouds.material.uniforms.drift.value = t * 0.0025
      if (id === 'sun') o.mesh.material.uniforms.t.value = t
      if (o.mesh.userData.ring) o.orbitGroup.getWorldPosition(o.mesh.userData.ring.material.uniforms.planetPos.value)
    }
    belt.inst.rotation.y = t * 0.012
  }
  return { scene, bodies, sunPos, belt, update }
}

/** 比大小：按真实直径排成一排（地球半径 0.55），左边露出一大块太阳的边 */
async function buildLineup(load) {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#020309')
  const light = new THREE.Vector3(-900, 260, 600)
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(700, 32, 16), new THREE.MeshBasicMaterial({ map: await load('stars.jpg'), side: THREE.BackSide, color: new THREE.Color(0.35, 0.38, 0.48), depthWrite: false })))
  const E = 0.55
  const items = []
  const sunR = (BODIES.sun.km / BODIES.earth.km) * E
  const sun = new THREE.Mesh(new THREE.SphereGeometry(sunR, 128, 64), new THREE.ShaderMaterial({ uniforms: { map: { value: await load('sun.jpg') }, t: { value: 0 }, bright: { value: 0.9 } }, vertexShader: PLANET_VS, fragmentShader: SUN_FS }))
  sun.position.set(-sunR - 1.2, 0, 0)
  scene.add(sun)
  items.push({ id: 'sun', mesh: sun, r: sunR, x: -1.2 })
  let x = 2.2
  for (const id of PLANETS) {
    const b = BODIES[id]
    const r = (b.km / BODIES.earth.km) * E
    const span = b.ring ? r * 2.27 : r
    x += span
    const map = await load(b.tex)
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(r, 96, 48),
      new THREE.ShaderMaterial({
        uniforms: { map: { value: map }, nightMap: { value: map }, hasNight: { value: 0 }, sunPos: { value: light }, atmo: { value: new THREE.Color(b.glow).multiplyScalar(0.5) }, ambient: { value: 0.12 }, gain: { value: 1 } },
        vertexShader: PLANET_VS,
        fragmentShader: PLANET_FS
      })
    )
    const g = new THREE.Group()
    g.position.set(x, 0, 0)
    g.rotation.z = Math.min(30, b.tilt) * DEG * (id === 'uranus' ? 3 : 1)
    g.add(mesh)
    if (b.ring) {
      const inner = r * 1.24, outer = r * 2.27
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(inner, outer, 160, 1),
        new THREE.ShaderMaterial({
          uniforms: { map: { value: await load(b.ring) }, sunPos: { value: light }, planetPos: { value: new THREE.Vector3(x, 0, 0) }, planetR: { value: r }, inner: { value: inner }, outer: { value: outer } },
          vertexShader: RING_VS,
          fragmentShader: RING_FS,
          side: THREE.DoubleSide,
          transparent: true,
          depthWrite: false
        })
      )
      ring.rotation.x = -Math.PI / 2 + 0.35
      g.add(ring)
    }
    scene.add(g)
    items.push({ id, mesh, group: g, r, x })
    x += span + 1.1 + r * 0.25
  }
  const update = (t) => {
    sun.material.uniforms.t.value = t
    for (const it of items) if (it.group) it.mesh.rotation.y = t * BODIES[it.id].spin
  }
  return { scene, items, width: x, update }
}

// ── HUD 样式 ───────────────────────────────────────────────────────────

const CSS = (accent) => `
.s3-root { position:absolute; left:0; top:0; width:1920px; height:1080px; transform-origin:0 0; pointer-events:none; color:#eef3ff;
  font-family:"Noto Sans SC","Source Han Sans SC","Microsoft YaHei",sans-serif; --a:${accent}; }
.s3-mono { font-family:"Bahnschrift","DIN Alternate","Consolas",monospace; }
.s3-frame { position:absolute; inset:36px; }
.s3-frame i { position:absolute; width:46px; height:46px; border:2px solid rgba(200,215,255,.32); }
.s3-frame i:nth-child(1){ left:0; top:0; border-right:none; border-bottom:none }
.s3-frame i:nth-child(2){ right:0; top:0; border-left:none; border-bottom:none }
.s3-frame i:nth-child(3){ left:0; bottom:0; border-right:none; border-top:none }
.s3-frame i:nth-child(4){ right:0; bottom:0; border-left:none; border-top:none }
.s3-shot { position:absolute; inset:0; opacity:0; }
.s3-kicker { position:absolute; font:600 22px/1 "Bahnschrift","Consolas",monospace; letter-spacing:.42em; color:var(--a); }
.s3-name { position:absolute; font-weight:900; letter-spacing:.04em; text-shadow:0 0 40px rgba(0,0,0,.6); }
.s3-en { position:absolute; font:700 26px/1 "Bahnschrift","Consolas",monospace; letter-spacing:.5em; color:rgba(220,230,255,.55); }
.s3-tag { position:absolute; white-space:nowrap; padding:8px 18px; border-radius:30px; border:1.5px solid var(--a); color:var(--a); font-size:22px; font-weight:700; letter-spacing:.12em; background:rgba(5,10,25,.4); }
.s3-card { position:absolute; width:520px; padding:22px 28px 10px; border-radius:18px; background:linear-gradient(135deg,rgba(18,26,52,.62),rgba(8,12,28,.42));
  border:1px solid rgba(160,185,255,.22); backdrop-filter:blur(14px); box-shadow:0 20px 60px rgba(0,0,0,.35); }
.s3-row { display:flex; align-items:baseline; justify-content:space-between; padding:12px 0; border-bottom:1px solid rgba(160,185,255,.13); }
.s3-row:last-child { border-bottom:none; }
.s3-row b { font-size:24px; font-weight:500; color:rgba(215,225,255,.68); letter-spacing:.08em; }
.s3-row span { font:700 40px/1 "Bahnschrift","Consolas",monospace; color:#fff; }
.s3-row em { font-style:normal; font-size:22px; margin-left:8px; color:var(--a); }
.s3-big { position:absolute; text-align:left; }
.s3-big .v { font:800 150px/0.9 "Bahnschrift","DIN Alternate","Consolas",monospace; color:#fff; text-shadow:0 6px 26px rgba(0,0,0,.75), 0 0 50px color-mix(in srgb, var(--a) 55%, transparent); }
.s3-big .u { font:700 52px/1 "Bahnschrift","Consolas",monospace; color:var(--a); margin-left:10px; }
.s3-big .l { display:block; margin-top:14px; font-size:30px; font-weight:700; color:rgba(230,238,255,.9); letter-spacing:.06em; text-shadow:0 2px 12px rgba(0,0,0,.85); }
.s3-pin { position:absolute; left:0; top:0; }
.s3-pin .dot { position:absolute; left:-10px; top:-10px; width:20px; height:20px; border-radius:50%; background:#fff; box-shadow:0 0 18px 6px var(--a); }
.s3-pin .ring { position:absolute; left:-32px; top:-32px; width:64px; height:64px; border-radius:50%; border:2px solid var(--a); }
.s3-pin .line { position:absolute; left:0; top:0; width:150px; height:2px; background:linear-gradient(90deg,#fff,rgba(255,255,255,.2)); transform-origin:0 50%; transform:rotate(-35deg); }
.s3-pin .txt { position:absolute; left:118px; top:-126px; white-space:nowrap; padding:10px 20px; border-radius:30px; background:rgba(6,10,26,.6); border:1.5px solid var(--a); font-size:28px; font-weight:800; }
.s3-label { position:absolute; left:0; top:0; }
.s3-label .t { position:absolute; left:14px; top:-44px; white-space:nowrap; font-size:24px; font-weight:800; text-shadow:0 2px 10px rgba(0,0,0,.8); }
.s3-label .t small { display:block; font:600 14px/1.2 "Bahnschrift",monospace; letter-spacing:.3em; color:rgba(200,215,255,.6); }
.s3-label .d { position:absolute; left:-5px; top:-5px; width:10px; height:10px; border-radius:50%; border:2px solid #fff; }
.s3-track { position:absolute; right:96px; top:84px; display:flex; gap:16px; align-items:center; }
.s3-track .p { width:14px; height:14px; border-radius:50%; background:rgba(200,215,255,.22); }
.s3-track .p.on { background:var(--a); box-shadow:0 0 14px var(--a); }
.s3-track .n { font:700 20px/1 "Bahnschrift",monospace; letter-spacing:.2em; color:rgba(220,230,255,.7); margin-right:6px; }
.s3-title { position:absolute; left:0; right:0; text-align:center; font-weight:900; letter-spacing:.06em; text-shadow:0 6px 30px rgba(0,0,0,.7), 0 0 60px rgba(120,170,255,.4); }
.s3-sub { position:absolute; left:0; right:0; text-align:center; font-size:38px; font-weight:600; color:rgba(225,235,255,.85); letter-spacing:.18em; text-shadow:0 3px 16px rgba(0,0,0,.8); }
.s3-chips { position:absolute; left:0; right:0; display:flex; justify-content:center; gap:34px; }
.s3-chip { display:flex; align-items:center; gap:18px; padding:16px 30px 16px 18px; border-radius:60px; background:rgba(10,16,36,.55); border:1px solid rgba(160,185,255,.25); backdrop-filter:blur(10px); }
.s3-chip b { font-size:26px; color:rgba(215,225,255,.7); font-weight:600; }
.s3-chip span { font-size:34px; font-weight:900; }
.s3-mini { width:58px; height:58px; border-radius:50%; background-size:200% 100%; box-shadow:inset -14px -10px 22px rgba(0,0,0,.75), 0 0 18px rgba(140,180,255,.25); }
.s3-mini.sun { box-shadow:0 0 30px rgba(255,170,60,.85); }
.s3-dash { width:120px; border-top:3px dashed rgba(200,215,255,.5); }
.s3-notes { position:absolute; left:0; right:0; top:236px; display:flex; justify-content:center; gap:28px; }
.s3-note { position:relative; padding:14px 26px; border-radius:14px; background:rgba(6,10,26,.66); border:1.5px solid var(--a); font-size:34px; font-weight:900; white-space:nowrap; }
.s3-note .x { font:800 52px/1 "Bahnschrift",monospace; color:var(--a); margin-right:10px; }
.s3-cn { position:absolute; left:0; top:0; }
.s3-cn .t { position:absolute; left:-80px; width:160px; top:16px; text-align:center; font-size:24px; font-weight:800; white-space:nowrap; text-shadow:0 2px 10px #000; }
.s3-cn .t small { display:block; font:600 16px/1.3 "Bahnschrift",monospace; color:rgba(200,215,255,.65); letter-spacing:.1em; }
.s3-flash { position:absolute; inset:0; background:#fff; opacity:0; }
.s3-row2 { position:absolute; left:0; right:0; display:flex; justify-content:center; gap:26px; }
.s3-row2 .it { display:flex; flex-direction:column; align-items:center; gap:10px; font-size:22px; font-weight:800; }
`

// ── 主入口 ─────────────────────────────────────────────────────────────

export async function createSolarShow(opts = {}) {
  const { width: W, height: H, duration: D } = MG.config
  const accent = opts.accent || '#6fe7ff'
  const shots = (opts.shots || []).map((s) => ({ ...s })).sort((a, b) => (a.at ?? 0) - (b.at ?? 0))
  shots.forEach((s, i) => (s.end = i + 1 < shots.length ? shots[i + 1].at : D))
  const rnd = MG.random(opts.seed ?? 7)

  // 贴图（全部读完再出帧）
  const loader = new THREE.TextureLoader()
  const cache = new Map()
  const load = (name) => {
    if (!cache.has(name)) {
      cache.set(
        name,
        loader.loadAsync(TEX + name).then((tex) => {
          tex.colorSpace = THREE.SRGBColorSpace
          tex.anisotropy = 8
          return tex
        })
      )
    }
    return cache.get(name)
  }
  const ready = (async () => {
    const sys = await buildSystem(load, rnd, opts)
    const cmp = shots.some((s) => s.type === 'compare') ? await buildLineup(load) : null
    return { sys, cmp }
  })()
  MG.delay(ready)
  const { sys, cmp } = await ready

  const canvas = $q(opts.canvas || '#gl')
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(1)
  renderer.setSize(W, H, false)
  // 太阳是高亮（> 1）：OutputPass 按这里做色调映射，亮部柔和地压下来，不会一片死白
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = 1.0
  const camera = new THREE.PerspectiveCamera(42, W / H, 0.05, 2000)
  const composerOf = (scene) => {
    const c = new EffectComposer(renderer)
    c.setPixelRatio(1)
    c.setSize(W, H)
    c.addPass(new RenderPass(scene, camera))
    c.addPass(new UnrealBloomPass(new THREE.Vector2(W, H), 0.6, 0.5, 1.0))
    c.addPass(new OutputPass())
    return c
  }
  const mainComposer = composerOf(sys.scene)
  const cmpComposer = cmp ? composerOf(cmp.scene) : null

  // ── 镜头：每个镜头一个姿态函数（位置、看向哪、视角），镜头之间连续飞过去 ──
  const tmpV = new THREE.Vector3()
  const worldPos = (id) => sys.bodies[id].orbitGroup.getWorldPosition(new THREE.Vector3())
  /** 跟着天体：从太阳方向偏 ang 度看过去（能看到受光面），天体放在画面右边三分之一 */
  const framePose = (id, lt, dur, opt = {}) => {
    const b = BODIES[id]
    const p = worldPos(id)
    // 相机在向着太阳的一侧、偏开 ang 度：太阳在相机身后（不进画面），行星大半受光、晨昏线在一边
    const toSun = id === 'sun' ? new THREE.Vector3(0, 0, 1) : p.clone().setY(0).normalize().negate()
    const ang = (opt.ang ?? 62) * DEG + lt * (opt.orbit ?? 0.035)
    const dir = toSun.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), ang)
    const dist = b.r * (opt.dist ?? (b.ring ? 6.4 : 4.6)) * (1 - 0.1 * easeOut(lt / Math.max(1, dur)))
    const pos = p.clone().addScaledVector(dir, dist).add(new THREE.Vector3(0, b.r * (opt.lift ?? 0.55), 0))
    // 看的点往左挪：天体落在画面右三分之一
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3().subVectors(p, pos).normalize(), new THREE.Vector3(0, 1, 0)).normalize()
    const look = p.clone().addScaledVector(right, -b.r * (opt.side ?? (b.ring ? 1.9 : 1.15)))
    return { pos, look, fov: 40 }
  }
  const pose = (s, lt) => {
    const dur = s.end - s.at
    const k = lt / Math.max(0.5, dur)
    switch (s.type) {
      case 'intro': {
        const e = ease(k)
        return { pos: new THREE.Vector3(Math.sin(lt * 0.08) * 6, 30 - 14 * e, 160 - 92 * e), look: new THREE.Vector3(0, 6 - 9 * e, 0), fov: 40 }
      }
      case 'sun':
        return framePose('sun', lt, dur, { dist: 4.4, ang: 20, side: 1.0, lift: 0.3, orbit: 0.03 })
      case 'overview':
      case 'outro': {
        const out = s.type === 'outro'
        const a = 0.35 + lt * 0.035
        const r = out ? 118 + 14 * ease(k) : 106 - 8 * ease(k)
        // 收尾时看的点往上抬：太阳落到画面下半，标题和行星图标那一排在上面的暗处
        return { pos: new THREE.Vector3(Math.sin(a) * r, out ? 62 : 64, Math.cos(a) * r), look: new THREE.Vector3(0, out ? 26 : -6, 0), fov: 46 }
      }
      case 'belt': {
        const a = (s.angle ?? 5.5) + lt * 0.045 // 默认朝向避开土星 / 木星（它们太亮太大会抢画面）
        const r = BELT_R - 3.4
        const pos = new THREE.Vector3(Math.cos(a) * r, 1.0, -Math.sin(a) * r)
        const look = new THREE.Vector3(Math.cos(a + 0.36) * (BELT_R + 0.6), -0.3, -Math.sin(a + 0.36) * (BELT_R + 0.6))
        return { pos, look, fov: 55 }
      }
      case 'compare': {
        const e = ease(c01(k * 1.25))
        const x = 3.5 + 25 * e
        const dist = 9 + 66 * e
        return { pos: new THREE.Vector3(x, 1.5 + 6 * e, dist), look: new THREE.Vector3(x, 0, 0), fov: 30, scene: 'cmp' }
      }
      case 'planet':
      case 'fact': {
        const id = s.body && BODIES[s.body] ? s.body : 'earth'
        return framePose(id, lt, dur)
      }
      default:
        return { pos: new THREE.Vector3(0, 60, 100), look: new THREE.Vector3(), fov: 45 }
    }
  }
  /** 这一刻的镜头：本镜头姿态；开头 FLY 秒从上一镜头的结尾姿态飞过来（中途抬高一点，像在飞） */
  const FLY = 1.15
  const camAt = (t) => {
    let i = shots.length - 1
    while (i > 0 && shots[i].at > t) i -= 1
    const s = shots[Math.max(0, i)]
    if (!s) return { pos: new THREE.Vector3(0, 60, 100), look: new THREE.Vector3(), fov: 45, scene: 'main' }
    const cur = pose(s, t - s.at)
    const prev = shots[i - 1]
    const lt = t - s.at
    if (!prev || lt >= FLY || (cur.scene || 'main') !== (pose(prev, 0).scene || 'main')) return { ...cur, scene: cur.scene || 'main' }
    const from = pose(prev, s.at - prev.at)
    const e = ease(lt / FLY)
    const pos = from.pos.clone().lerp(cur.pos, e)
    const span = from.pos.distanceTo(cur.pos)
    pos.y += Math.sin(e * Math.PI) * Math.min(18, span * 0.22)
    return { pos, look: from.look.clone().lerp(cur.look, e), fov: from.fov + (cur.fov - from.fov) * e, scene: cur.scene || 'main' }
  }

  // 地球特写：月球摆到地球的右后方（画面右上角露一点，不会从镜头前挡住地球）
  {
    const es = shots.find((s) => (s.type === 'planet' || s.type === 'fact') && s.body === 'earth')
    const mo = sys.bodies.moon
    if (es && mo) {
      const mid = (es.at + es.end) / 2
      sys.update(mid)
      const camP = pose(es, mid - es.at).pos
      const ep = worldPos('earth')
      const back = ep.clone().sub(camP).setY(0).normalize()
      const right = new THREE.Vector3().crossVectors(back, new THREE.Vector3(0, 1, 0)).normalize()
      const d = back.multiplyScalar(0.75).addScaledVector(right, 0.66)
      const want = Math.atan2(-d.z, d.x)
      mo.phase = want - mo.w * mid * 0.35
    }
  }

  // 有标注的行星：转到标注的那一面在镜头中段正对着镜头
  for (const s of shots) {
    if (s.type !== 'planet' || !s.body || !BODIES[s.body]) continue
    const co = s.callout === false ? null : s.callout || BODIES[s.body].callout
    if (!co) continue
    const mid = (s.at + s.end) / 2
    sys.update(mid)
    const o = sys.bodies[s.body]
    o.spinOffset = 0
    sys.update(mid)
    const camP = pose(s, mid - s.at).pos
    const toCam = camP.clone().sub(worldPos(s.body)).normalize()
    // 标注点在不自转时的世界方向
    o.mesh.rotation.y = 0
    o.mesh.updateWorldMatrix(true, false) // 连父级（公转 / 倾斜）一起更新，不然用的是旧矩阵
    const local = latLonLocal(co.lat, co.lon, 1)
    const w = local.clone().applyMatrix4(o.mesh.matrixWorld).sub(o.mesh.getWorldPosition(new THREE.Vector3())).normalize()
    // 绕自转轴（倾斜后的 y）找让 w 最靠近 toCam 的角度
    const axis = new THREE.Vector3(0, 1, 0).applyQuaternion(o.tiltGroup.getWorldQuaternion(new THREE.Quaternion()))
    let best = 0, bestDot = -2
    for (let a = 0; a < 360; a += 2) {
      const d = w.clone().applyAxisAngle(axis, a * DEG).dot(toCam)
      if (d > bestDot) { bestDot = d; best = a * DEG }
    }
    o.spinOffset = best - mid * BODIES[s.body].spin
  }

  // ── HUD ──
  const ui = $q(opts.ui || '#ui')
  const style = document.createElement('style')
  style.textContent = CSS(accent)
  document.head.appendChild(style)
  const root = document.createElement('div')
  root.className = 's3-root'
  const SC = W / 1920
  root.style.transform = `scale(${SC})`
  root.style.height = `${H / SC}px`
  ui.appendChild(root)
  const HH = H / SC // HUD 坐标系的高（竖屏时比 1080 高）
  root.insertAdjacentHTML('beforeend', `<div class="s3-frame"><i></i><i></i><i></i><i></i></div>`)
  const mini = (id, size = 58) =>
    `<div class="s3-mini ${id === 'sun' ? 'sun' : ''}" style="width:${size}px;height:${size}px;background-image:url(${TEX}${BODIES[id].tex})"></div>`
  const tl = gsap.timeline({ paused: true, defaults: { ease: 'power3.out' } })
  const projected = [] // { el, get: () => Vector3 | null, scene }
  /** 跟着 3D 点走的 HUD 套一层定位壳：每帧改壳的 transform，里面的元素给 GSAP 做进场（两边都写 transform 会互相覆盖） */
  const anchorOf = (child) => {
    const a = document.createElement('div')
    a.style.cssText = 'position:absolute;left:0;top:0;'
    a.appendChild(child)
    return a
  }
  const counters = []

  /** 数字滚动：value 字符串里的数字从 0 滚上去（保留小数位）；「8分20」这种不滚 */
  const countUp = (el, value, at, dur = 1.1) => {
    const m = /^(-?)(\d+(?:\.\d+)?)$/.exec(String(value))
    if (!m) { el.textContent = value; return }
    const target = parseFloat(m[2])
    const dec = (m[2].split('.')[1] || '').length
    const o = { v: 0 }
    el.textContent = m[1] + (0).toFixed(dec)
    tl.to(o, { v: target, duration: dur, ease: 'power2.out', onUpdate: () => (el.textContent = m[1] + o.v.toFixed(dec)) }, at)
  }
  const stagger = (sel, root2, at, gap, from) => root2.querySelectorAll(sel).forEach((el, i) => tl.from(el, from, at + i * gap))

  const tracker = document.createElement('div')
  tracker.className = 's3-track'
  tracker.innerHTML = `<span class="n">0/8</span>` + PLANETS.map((id) => `<i class="p" data-id="${id}"></i>`).join('')
  root.appendChild(tracker)
  gsap.set(tracker, { opacity: 0 })

  const planetShots = shots.filter((s) => s.type === 'planet' && PLANETS.includes(s.body))
  shots.forEach((s, si) => {
    const el = document.createElement('div')
    el.className = 's3-shot'
    root.appendChild(el)
    const t0 = s.at
    const t1 = s.end
    const dur = t1 - t0
    const fin = Math.min(0.55, dur * 0.4) // 进场稍晚一点：镜头先飞到
    tl.set(el, { opacity: 1 }, t0)
    tl.to(el, { opacity: 0, duration: 0.3, ease: 'power1.in' }, Math.max(t0 + 0.4, t1 - 0.32))
    const b = s.body && BODIES[s.body] ? BODIES[s.body] : null
    if (s.type === 'intro') {
      el.innerHTML = `<div class="s3-kicker" style="left:0;right:0;text-align:center;top:${HH * 0.28}px">${esc(s.kicker || 'SCIENCE · SOLAR SYSTEM')}</div>
        <div class="s3-title" style="top:${HH * 0.31}px;font-size:150px">${esc(s.title || '太阳系')}</div>
        <div class="s3-sub" style="top:${HH * 0.31 + 190}px">${esc(s.sub || '')}</div>
        <div class="s3-chips" style="top:${HH * 0.31 + 280}px">${(s.chips || [])
          .map((c) => `<div class="s3-chip">${c.body && BODIES[c.body] ? mini(c.body) : '<div class="s3-dash"></div>'}<div><b>${esc(c.label)}</b><br><span>${esc(c.value)}</span></div></div>`)
          .join('')}</div>`
      tl.from(el.querySelector('.s3-kicker'), { opacity: 0, letterSpacing: '1.2em', duration: 0.9 }, t0 + 0.2)
      tl.from(el.querySelector('.s3-title'), { opacity: 0, scale: 1.25, filter: 'blur(18px)', duration: 1.0, ease: 'expo.out' }, t0 + 0.35)
      tl.from(el.querySelector('.s3-sub'), { opacity: 0, y: 30, duration: 0.6 }, t0 + 0.75)
      stagger('.s3-chip', el, t0 + Math.min(dur * 0.45, 2.2), 0.32, { opacity: 0, y: 40, scale: 0.9, duration: 0.5, ease: 'back.out(2)' })
      MG.sfx('riser', { at: t0, gain: -14 })
      MG.sfx('title-hit', { at: t0 + 0.4, gain: -10 })
      return
    }
    if (s.type === 'overview' || s.type === 'outro') {
      const out = s.type === 'outro'
      el.innerHTML = out
        ? `<div class="s3-title" style="top:${HH * 0.2}px;font-size:110px">${esc(s.title || '你最想去哪一颗？')}</div>
           <div class="s3-sub" style="top:${HH * 0.2 + 150}px">${esc(s.sub || '')}</div>
           <div class="s3-row2" style="top:${HH * 0.2 + 250}px">${PLANETS.map((id) => `<div class="it">${mini(id, 76)}${BODIES[id].cn}</div>`).join('')}</div>`
        : `<div class="s3-kicker" style="left:110px;top:110px">${esc(s.kicker || 'OVERVIEW')}</div><div class="s3-name" style="left:104px;top:142px;font-size:84px">${esc(s.title || '八大行星')}</div>`
      if (out) {
        tl.from(el.querySelector('.s3-title'), { opacity: 0, y: 40, filter: 'blur(14px)', duration: 0.8, ease: 'expo.out' }, t0 + 0.5)
        tl.from(el.querySelector('.s3-sub'), { opacity: 0, y: 20, duration: 0.5 }, t0 + 0.9)
        stagger('.s3-row2 .it', el, t0 + 1.1, 0.09, { opacity: 0, y: 30, scale: 0.6, duration: 0.45, ease: 'back.out(2.4)' })
        MG.sfx('sparkle', { at: t0 + 1.1, gain: -14 })
      } else {
        tl.from(el.querySelector('.s3-kicker'), { opacity: 0, x: -30, duration: 0.5 }, t0 + 0.3)
        tl.from(el.querySelector('.s3-name'), { opacity: 0, y: 30, duration: 0.6 }, t0 + 0.4)
        // 每颗行星挂名字（跟着 3D 走），依次出现；轨道线一圈圈画出来
        PLANETS.forEach((id, i) => {
          const lab = document.createElement('div')
          lab.className = 's3-label'
          lab.innerHTML = `<div class="d"></div><div class="t"><small>${BODIES[id].en}</small>${BODIES[id].cn}</div>`
          projected.push({ el: el.appendChild(anchorOf(lab)), scene: 'main', from: t0, to: t1, get: () => worldPos(id).add(new THREE.Vector3(0, BODIES[id].r, 0)) })
          tl.from(lab, { opacity: 0, scale: 0.6, duration: 0.35, ease: 'back.out(2)' }, t0 + 0.6 + i * Math.min(0.3, (dur - 1.5) / 9))
        })
        if (s.groups !== false) {
          for (const [txt, id] of [['岩石行星', 'mars'], ['巨行星', 'saturn']]) {
            const g = document.createElement('div')
            g.className = 's3-tag'
            g.textContent = txt
            const ga = el.appendChild(anchorOf(g))
            const r = BODIES[id].orbit
            projected.push({ el: ga, scene: 'main', from: t0, to: t1, get: () => new THREE.Vector3(r * 0.72, 0, r * 0.72) })
            tl.from(g, { opacity: 0, scale: 0.7, duration: 0.4, ease: 'back.out(2)' }, t0 + Math.min(dur * 0.55, 3.2) + (id === 'saturn' ? 0.5 : 0))
          }
        }
        MG.sfx('whoosh', { at: t0, gain: -14 })
      }
      return
    }
    if (s.type === 'compare' && cmp) {
      // 左边是太阳的一大块边：标题和对比结论居中放在上方的暗处
      el.innerHTML = `<div class="s3-kicker" style="left:0;right:0;text-align:center;top:92px">${esc(s.kicker || 'SIZE · 真实比例')}</div><div class="s3-name" style="left:0;right:0;text-align:center;top:124px;font-size:76px">${esc(s.title || '放在一起比一比')}</div><div class="s3-notes"></div><div class="s3-flash"></div>`
      tl.fromTo(el.querySelector('.s3-flash'), { opacity: 0.85 }, { opacity: 0, duration: 0.45, ease: 'power2.out' }, t0)
      tl.from(el.querySelector('.s3-name'), { opacity: 0, y: 30, duration: 0.6 }, t0 + 0.3)
      tl.from(el.querySelector('.s3-kicker'), { opacity: 0, y: -20, duration: 0.5 }, t0 + 0.25)
      cmp.items.forEach((it, i) => {
        if (it.id === 'sun') return
        const lab = document.createElement('div')
        lab.className = 's3-cn'
        const km = BODIES[it.id].km
        lab.innerHTML = `<div class="t">${BODIES[it.id].cn}<small>${km >= 10000 ? (km / 10000).toFixed(1) + ' 万km' : km + ' km'}</small></div>`
        projected.push({ el: el.appendChild(anchorOf(lab)), scene: 'cmp', from: t0, to: t1, dedupe: km, get: () => new THREE.Vector3(it.x, -it.r - (it.id === 'saturn' ? 0.6 : 0.15), 0) })
        tl.from(lab, { opacity: 0, y: 14, duration: 0.35 }, t0 + 0.5 + i * Math.min(0.32, dur * 0.06))
      })
      const notes = s.notes || [
        { text: '木星直径', x: '11×', sub: '地球', at: 0.45 },
        { text: '太阳直径', x: '10×', sub: '木星', at: 0.72 }
      ]
      notes.forEach((n, i) => {
        const d = document.createElement('div')
        d.className = 's3-note'
        d.innerHTML = n.sub ? `${esc(n.text)} ≈ <span class="x" style="margin:0 6px">${esc(n.x)}</span>${esc(n.sub)}` : `<span class="x">${esc(n.x || '')}</span>${esc(n.text)}`
        el.querySelector('.s3-notes').appendChild(d)
        // at：0..1 是镜头里的比例；atSec 是绝对秒（按旁白对齐时用）
        const nAt = Number.isFinite(n.atSec) ? clamp(n.atSec, t0 + 0.6, t1 - 0.6) : t0 + dur * (n.at ?? 0.5)
        tl.from(d, { opacity: 0, y: 30, scale: 0.85, duration: 0.5, ease: 'back.out(1.8)' }, nAt)
        MG.sfx('pop', { at: nAt, gain: -12 })
      })
      MG.sfx('zoom', { at: t0, gain: -10 })
      return
    }
    if (s.type === 'belt') {
      el.innerHTML = `<div class="s3-kicker" style="left:110px;top:${HH * 0.36}px">${esc(s.kicker || 'ASTEROID BELT')}</div><div class="s3-name" style="left:104px;top:${HH * 0.36 + 34}px;font-size:96px">${esc(s.title || '小行星带')}</div>
        <div class="s3-big" style="left:110px;top:${HH * 0.36 + 170}px"><span class="v" style="font-size:110px">${esc(s.big?.value || '100')}</span><span class="u">${esc(s.big?.unit || '万+')}</span><span class="l">${esc(s.big?.label || '颗大于 1 公里的小行星')}</span></div>`
      tl.from(el.querySelector('.s3-kicker'), { opacity: 0, x: -30, duration: 0.5 }, t0 + fin)
      tl.from(el.querySelector('.s3-name'), { opacity: 0, y: 40, duration: 0.6 }, t0 + fin + 0.1)
      tl.from(el.querySelector('.s3-big'), { opacity: 0, y: 30, duration: 0.6 }, t0 + fin + 0.35)
      countUp(el.querySelector('.s3-big .v'), s.big?.value || '100', t0 + fin + 0.35)
      MG.sfx('flyby', { at: t0, gain: -12 })
      MG.sfx('number-roll', { at: t0 + fin + 0.35, gain: -16 })
      return
    }
    // sun / planet / fact：左边名字 + 数据卡，右边大数字（或标注）
    if (!b) return
    const id = s.body || 'sun'
    const idx = PLANETS.indexOf(id)
    const kicker = s.kicker || (idx >= 0 ? `NO.${idx + 1} · ${b.en}` : b.en)
    const stats = s.stats || b.stats
    const big = s.big === false ? null : s.big || b.big
    if (s.type === 'fact') {
      el.innerHTML = `<div class="s3-kicker" style="left:110px;top:${HH * 0.3}px">${esc(s.kicker || 'DID YOU KNOW')}</div>
        <div class="s3-name" style="left:104px;top:${HH * 0.3 + 34}px;font-size:84px;max-width:900px;line-height:1.15">${esc(s.title || '')}</div>
        <div class="s3-sub" style="left:110px;right:auto;text-align:left;top:${HH * 0.3 + 160}px;font-size:34px;max-width:900px;letter-spacing:.04em">${esc(s.text || '')}</div>`
      tl.from(el.querySelector('.s3-kicker'), { opacity: 0, x: -30, duration: 0.5 }, t0 + 0.2)
      tl.from(el.querySelector('.s3-name'), { opacity: 0, y: 30, duration: 0.6 }, t0 + 0.3)
      tl.from(el.querySelector('.s3-sub'), { opacity: 0, y: 20, duration: 0.5 }, t0 + 0.55)
      MG.sfx('whoosh-soft', { at: t0, gain: -14 })
      return
    }
    const top = HH * 0.16
    el.innerHTML = `<div class="s3-kicker" style="left:110px;top:${top}px">${esc(kicker)}</div>
      <div class="s3-name" style="left:102px;top:${top + 30}px;font-size:132px">${esc(s.title || b.cn)}</div>
      <div class="s3-tag" style="left:110px;top:${top + 200}px">${esc(s.tag || b.tag)}</div>
      <div class="s3-card" style="left:110px;top:${top + 268}px">${(stats || [])
        .slice(0, 4)
        .map((r) => `<div class="s3-row"><b>${esc(r[0])}</b><div><span>${esc(r[1])}</span><em>${esc(r[2] || '')}</em></div></div>`)
        .join('')}</div>
      ${big ? `<div class="s3-big" style="left:110px;top:${top + 296}px;"><span class="v">${esc(big.value)}</span><span class="u">${esc(big.unit || '')}</span><span class="l">${esc(big.label || '')}</span></div>` : ''}`
    tl.from(el.querySelector('.s3-kicker'), { opacity: 0, x: -30, duration: 0.45 }, t0 + fin)
    tl.from(el.querySelector('.s3-name'), { opacity: 0, y: 46, filter: 'blur(10px)', duration: 0.6, ease: 'expo.out' }, t0 + fin + 0.05)
    tl.from(el.querySelector('.s3-tag'), { opacity: 0, scale: 0.7, duration: 0.4, ease: 'back.out(2)' }, t0 + fin + 0.3)
    tl.from(el.querySelector('.s3-card'), { opacity: 0, x: -50, duration: 0.55 }, t0 + fin + 0.38)
    el.querySelectorAll('.s3-row span').forEach((sp, i) => countUp(sp, sp.textContent, t0 + fin + 0.45 + i * 0.12, 0.8))
    stagger('.s3-row', el, t0 + fin + 0.42, 0.12, { opacity: 0, x: -20, duration: 0.4 })
    if (big) {
      // 大数字接在数据卡后面、占同一个位置（数据卡先收走）：行星那边保持干净，表面标注也不会被挡
      // 数据卡进场（t0 + fin + 0.38 起 0.55 秒）走完、至少停 0.5 秒才收：两段补间重叠时 GSAP 会让卡片收不掉
      const cardOutMin = t0 + fin + 0.38 + 0.55 + 0.5
      const want = Number.isFinite(s.bigAt) ? s.bigAt : t0 + Math.min(Math.max(fin + 1.6, dur * 0.5), Math.max(fin + 0.8, dur - 1.4))
      const bigAt = clamp(want, cardOutMin + 0.32, Math.max(cardOutMin + 0.32, t1 - 0.9))
      tl.to(el.querySelector('.s3-card'), { opacity: 0, x: -40, duration: 0.3, ease: 'power2.in', immediateRender: false }, bigAt - 0.32)
      tl.from(el.querySelector('.s3-big'), { opacity: 0, y: 40, duration: 0.6 }, bigAt)
      countUp(el.querySelector('.s3-big .v'), big.value, bigAt, 1.0)
      MG.sfx('number-roll', { at: bigAt, gain: -15 })
    }
    // 表面标注（火星的奥林帕斯山、木星的大红斑…）
    const co = s.type === 'planet' ? (s.callout === false ? null : s.callout || b.callout) : null
    if (co) {
      const pin = document.createElement('div')
      pin.className = 's3-pin'
      pin.innerHTML = `<div class="ring"></div><div class="line"></div><div class="dot"></div><div class="txt">${esc(co.text)}</div>`
      const pa = el.appendChild(anchorOf(pin))
      const o = sys.bodies[id]
      const local = latLonLocal(co.lat, co.lon, b.r * 1.005)
      projected.push({ el: pa, scene: 'main', from: t0, to: t1, face: true, get: () => local.clone().applyMatrix4(o.mesh.matrixWorld), center: () => worldPos(id) })
      const at = t0 + Math.min(dur * 0.32, 2.2)
      tl.from(pin.querySelector('.dot'), { scale: 0, duration: 0.35, ease: 'back.out(3)' }, at)
      tl.from(pin.querySelector('.line'), { scaleX: 0, duration: 0.4 }, at + 0.12)
      tl.from(pin.querySelector('.txt'), { opacity: 0, x: -20, duration: 0.4 }, at + 0.35)
      tl.fromTo(pin.querySelector('.ring'), { scale: 0.3, opacity: 1 }, { scale: 1.8, opacity: 0, duration: 1.1, repeat: Math.max(0, Math.floor((t1 - at - 1) / 1.1)), ease: 'power2.out' }, at + 0.2)
      MG.sfx('pop', { at, gain: -12 })
    }
    // 进度点
    if (idx >= 0) {
      tl.to(tracker, { opacity: 1, duration: 0.4 }, t0 + 0.3)
      tl.call(() => {
        tracker.querySelectorAll('.p').forEach((p) => p.classList.toggle('on', PLANETS.indexOf(p.dataset.id) <= idx))
        tracker.querySelector('.n').textContent = `${idx + 1}/8`
      }, null, t0 + 0.3)
      const nextIsPlanet = shots[si + 1] && shots[si + 1].type === 'planet'
      if (!nextIsPlanet) tl.to(tracker, { opacity: 0, duration: 0.3 }, t1 - 0.3)
    }
    MG.sfx(s.type === 'sun' ? 'whoosh' : 'whoosh-soft', { at: t0, gain: -13 })
  })
  void planetShots
  void counters
  // 时间线要撑满整段（最后一个镜头的出场在 D 之后也不能截断）
  tl.to({}, { duration: 0.01 }, Math.max(0, D - 0.01))
  MG.add(tl)

  // ── 每帧：天体动起来、镜头、标注跟着 3D 点走、渲染 ──
  const v = new THREE.Vector3()
  MG.onFrame((t) => {
    sys.update(t)
    if (cmp) cmp.update(t)
    const c = camAt(t)
    camera.position.copy(c.pos)
    camera.fov = c.fov
    camera.updateProjectionMatrix()
    camera.lookAt(c.look)
    camera.updateMatrixWorld()
    const scene = c.scene === 'cmp' && cmp ? cmp.scene : sys.scene
    scene.updateMatrixWorld(true)
    for (const p of projected) {
      if (t < p.from - 0.05 || t > p.to + 0.05 || (p.scene || 'main') !== c.scene) {
        p.el.style.visibility = 'hidden'
        continue
      }
      const pt = p.get()
      if (!pt) continue
      let vis = true
      if (p.face && p.center) {
        const n = pt.clone().sub(p.center()).normalize()
        vis = n.dot(camera.position.clone().sub(pt).normalize()) > 0.12
      }
      v.copy(pt).project(camera)
      if (v.z > 1) vis = false
      p.el.style.visibility = vis ? 'visible' : 'hidden'
      p.sx = (((v.x + 1) / 2) * W) / SC
      p.vis = vis
      p.el.style.transform = `translate(${p.sx}px, ${(((1 - v.y) / 2) * H) / SC}px)`
    }
    // 比大小拉远后小行星的名字会挤成一团：按天体从大到小留，离已留下的太近（< 130px）就藏起来
    const keep = []
    for (const p of projected.filter((q) => q.dedupe && q.vis && q.el.style.visibility === 'visible').sort((a, b) => b.dedupe - a.dedupe)) {
      if (keep.some((x) => Math.abs(x - p.sx) < 130)) p.el.style.visibility = 'hidden'
      else keep.push(p.sx)
    }
    ; (c.scene === 'cmp' && cmpComposer ? cmpComposer : mainComposer).render()
  })
  return { THREE, scene: sys.scene, camera, renderer, bodies: sys.bodies, timeline: tl }
}
