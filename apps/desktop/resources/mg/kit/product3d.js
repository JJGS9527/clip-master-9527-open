/**
 * MGKit.product3d —— 三维产品展示（three.js，ES 模块）：口红 / 香水瓶 / 面霜罐 / 粉饼盒 / 礼盒，**程序建模，不要任何模型文件**。
 * 影棚布光（环境反射 + 主光 + 两侧轮廓光）、PBR 材质（金属管身、丝绒 / 缎光 / 水光膏体、玻璃、磨砂）、接触阴影、闪光粒子，
 * 动作：入场、开盖 / 旋出膏体、转台、换色号、光扫、镜头推拉 / 环绕、跟着 3D 点走的标注。
 *
 *   <script src="kb-mg://lib/gsap/dist/gsap.min.js"></script>
 *   <canvas id="stage3d"></canvas>
 *   <script type="module">
 *     import { createProduct } from 'kb-mg://lib/mg/kit/product3d.js'
 *     const p = await createProduct('#stage3d', { type: 'lipstick', color: '#b0102b', finish: 'matte', metal: 'gold' })
 *     const tl = gsap.timeline({ paused: true })
 *     p.intro(tl, { at: 0, duration: 1.2 })            // 从下方转着升上来
 *     p.open(tl, { at: 1.4, duration: 1.2 })           // 拔盖（盖子放到旁边）+ 旋出膏体
 *     p.turntable(tl, { at: 2.6, duration: 2.4, turns: 0.5 })
 *     p.callout(tl, 'tip', '丝绒雾面', { at: 2.9 })     // 标注：点在膏体上，线 + 标签跟着 3D 位置走
 *     p.shade(tl, '#8e2a3a', { at: 5.2 })              // 换色号（膏体颜色渐变过去）
 *     p.sweep(tl, { at: 5.8 })                         // 一道光从左扫到右
 *     p.hero(tl, { at: 6.2, duration: 1.6 })           // 收尾推近
 *     MG.add(tl)
 *   </script>
 *
 * createProduct(canvas 或容器, 选项)（异步）：
 *   type：'lipstick' 口红 / 'bottle' 香水瓶 / 'jar' 面霜罐 / 'compact' 粉饼盒 / 'box' 礼盒
 *   color：主色（口红膏体 / 香水液体 / 面霜 / 粉饼 / 礼盒）；finish：'matte' 雾面 / 'satin' 缎光（默认）/ 'gloss' 水光 / 'metallic' 珠光
 *   metal：管身 / 盖子 'gold' / 'rose-gold' / 'silver' / 'chrome' / 'black' 亮黑 / 'white' 陶瓷白 / '#色值'
 *   label：印在瓶身 / 礼盒上的品牌字（box / bottle）；labelColor
 *   backdrop：[中心色, 边缘色] 影棚背景渐变（默认暗酒红）；background: null = 透明（叠加层，CSS 背景透出来；玻璃瓶在透明背景上会发暗）
 *   floor：'shadow'（默认，接触阴影）/ 'none'；sparkles：闪光粒子数（默认 36，0 = 不要）；glow：true = 高光辉光（Bloom，不透明背景才有效）
 *   idle：true（默认）= 停留时轻微漂浮 / 摆动（画面不死）；x / y：产品在画面里的偏移（世界单位，右侧留字就给负 x）；scale；exposure
 *   camera：{ az 水平角°, el 俯仰角°, dist 距离, y 看向的高度, fov }（默认按产品类型取景）
 * 每帧由 MG.onRender 自动绘制（不用自己调 renderer.render）。标注是 DOM，插在 canvas 的父元素里（默认 z-index 10）。
 *
 * p.intro(tl, { at, duration, style })         入场：'rise' 转着升上来（默认）/ 'drop' 落下回弹 / 'spin' 原地转着放大 / 'zoom' 镜头从远推近
 * p.open(tl, { at, duration }) / p.close(…)    口红拔盖 + 旋出膏体；香水 / 面霜掀盖放到一边；粉饼盒翻开镜面盖；礼盒掀盖
 * p.turntable(tl, { at, duration, turns, ease }) 转台（只转产品本体，放到一边的盖子不跟着转）
 * p.shade(tl, 颜色, { at, duration })         换色号（口红膏体 / 液体 / 粉饼 / 盒子颜色渐变）
 * p.sweep(tl, { at, duration, color })        一道光从左扫到右（金属管身上的高光跟着走）
 * p.camera(tl, { az, el, dist, x, y, fov }, { at, duration, ease }) 镜头移到指定位置（值可以写 '+=10' 相对）
 * p.hero(tl, { at, duration }) / p.orbit(tl, { at, duration, degrees }) 收尾推近 / 环绕
 * p.callout(tl, 锚点, 文字, { at, side: 'left' | 'right', sub: '小字', color, distance }) → 标注 DOM
 *   锚点：'tip' 膏体顶 / 'bullet' 膏体 / 'cap' 盖子 / 'body' 瓶身 / 'band' 金属环 / 'top' 顶部 / 'center' 中心，或 [x, y, z]（产品坐标）
 * p.sparkle(tl, { at, duration, to })         闪光粒子淡入到 to（0–1，默认 1）；p.float(tl, { at, amount })  漂浮幅度
 * p.toScreen(锚点) → [x, y]；p.THREE / scene / camera / renderer / product / body / parts / rig（镜头参数，可以直接 tl.to(p.rig, …)）
 */
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'

const DEG = Math.PI / 180
const W0 = () => (window.MG && MG.config.width) || 1920
const H0 = () => (window.MG && MG.config.height) || 1080
const warn = (msg) => (window.MG && MG.warn ? MG.warn(msg) : console.warn(msg))

const METALS = {
  gold: { color: '#e4b264', metalness: 1, roughness: 0.2 },
  'rose-gold': { color: '#e6ab93', metalness: 1, roughness: 0.22 },
  silver: { color: '#d8dade', metalness: 1, roughness: 0.16 },
  chrome: { color: '#f2f4f8', metalness: 1, roughness: 0.05 },
  black: { color: '#121216', metalness: 0.25, roughness: 0.12, clearcoat: 1 },
  white: { color: '#f2efea', metalness: 0, roughness: 0.32, clearcoat: 0.7 }
}

function metalMaterial(spec) {
  const m = typeof spec === 'string' && METALS[spec] ? METALS[spec] : null
  const color = m ? m.color : typeof spec === 'string' ? spec : '#d9b56c'
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(color),
    metalness: m ? m.metalness : 1,
    roughness: m ? m.roughness : 0.2,
    clearcoat: m && m.clearcoat !== undefined ? m.clearcoat : 0.35,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.25
  })
}

/** 膏体 / 粉体 / 液体以外的「有颜色的面」：雾面带绒感、缎光、水光、珠光 */
/**
 * 膏体 / 粉体 / 盒子这类「有颜色的面」：雾面带一点绒感、缎光、水光、珠光。
 * 绒感（sheen）只给一点、颜色贴近本色：给多了或者偏白，正红会被洗成珊瑚粉（色号就不准了）。
 */
/**
 * 显色补偿：影棚里主光 + 轮廓光 + 环境一起照，受光面大约是本色的 1.6 倍亮 ——
 * 不补的话正红渲出来是珊瑚红、豆沙是浅粉，和色板对不上。按线性空间把底色压到 0.62，受光面就回到色号本身。
 */
const SHADE_COMP = 0.62
const shadeColor = (hex) => new THREE.Color(hex).multiplyScalar(SHADE_COMP)

function finishMaterial(color, finish) {
  const c = shadeColor(color)
  const sheenColor = c.clone().lerp(new THREE.Color('#ffffff'), 0.12)
  // 环境反射压低：影棚环境很亮，照满的话漫反射会比色号本身浅一两档（正红变珊瑚、豆沙变浅粉），和色板对不上
  const base = { color: c, envMapIntensity: 0.5 }
  if (finish === 'matte') return new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.66, metalness: 0, sheen: 0.3, sheenRoughness: 0.85, sheenColor })
  if (finish === 'gloss') return new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.14, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05 })
  if (finish === 'metallic') return new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.3, metalness: 0.5, clearcoat: 0.6, iridescence: 0.2 })
  return new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.34, metalness: 0, clearcoat: 0.3, clearcoatRoughness: 0.22, sheen: 0.15, sheenRoughness: 0.6, sheenColor })
}

function glassMaterial(tint) {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    metalness: 0,
    roughness: 0.03,
    transmission: 1,
    thickness: 0.9,
    ior: 1.47,
    attenuationColor: new THREE.Color(tint),
    attenuationDistance: 0.75,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
    envMapIntensity: 1.4,
    side: THREE.DoubleSide
  })
}

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

function radialTexture(inner, outer, size = 512) {
  return canvasTexture(size, size, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h * 0.46, 0, w / 2, h * 0.5, w * 0.72)
    gr.addColorStop(0, inner)
    gr.addColorStop(1, outer)
    g.fillStyle = gr
    g.fillRect(0, 0, w, h)
  })
}

function labelTexture(text, color, w = 1024, h = 420) {
  return canvasTexture(w, h, (g) => {
    g.clearRect(0, 0, w, h)
    g.fillStyle = color
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    const lines = String(text).split('\n')
    const size = Math.min(h / (lines.length * 1.25), (w * 1.6) / Math.max(4, ...lines.map((l) => l.length)))
    g.font = `600 ${size}px "Noto Serif SC", "Songti SC", "Times New Roman", serif`
    lines.forEach((line, i) => g.fillText(line, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 1.2))
  })
}

/** 旋转体：points = [[半径, 高度], …]（从下到上 / 从里到外），segments 圈数 */
function lathe(points, segments = 96) {
  return new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segments)
}

/** 口红膏体：圆柱 + 斜切的顶面（经典 45° 斜切口） */
function bulletGeometry(radius, height, drop) {
  const g = new THREE.CylinderGeometry(radius, radius, height, 72, 24)
  g.translate(0, height / 2, 0)
  const pos = g.attributes.position
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const cut = height - ((x + radius) / (2 * radius)) * drop
    if (y > cut) pos.setY(i, cut)
  }
  // 斜面边缘稍微收一点，不是一刀切的硬棱
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const y = pos.getY(i)
    const cut = height - ((x + radius) / (2 * radius)) * drop
    const near = cut - y
    if (near < 0.03) {
      const k = 0.965 + (near / 0.03) * 0.035
      pos.setX(i, x * k)
      pos.setZ(i, z * k)
    }
  }
  g.computeVertexNormals()
  return g
}

function mesh(geo, mat) {
  const m = new THREE.Mesh(geo, mat)
  m.castShadow = false
  return m
}

// ── 各类产品的建模：返回 { product, body, parts, anchors, height, camera, open(tl, at, d), close(tl, at, d), recolor(color) } ──

function buildLipstick(o) {
  const product = new THREE.Group()
  const body = new THREE.Group()
  product.add(body)
  const metal = metalMaterial(o.metal)
  const accent = metalMaterial(o.accent || (o.metal === 'black' || o.metal === 'white' ? 'gold' : o.metal))
  const tube = mesh(lathe([[0, 0], [0.3, 0], [0.334, 0.012], [0.342, 0.04], [0.342, 0.9], [0.3, 0.9]]), metal)
  const band = mesh(lathe([[0.3, 0.88], [0.346, 0.884], [0.349, 0.9], [0.349, 0.955], [0.345, 0.97], [0.3, 0.97]]), accent)
  const riser = new THREE.Group()
  const sleeve = mesh(lathe([[0.27, 0.45], [0.284, 0.46], [0.284, 0.99], [0.27, 1.0]], 72), accent)
  const bulletMat = finishMaterial(o.color, o.finish)
  const bullet = mesh(bulletGeometry(0.232, 0.8, 0.34), bulletMat)
  bullet.position.y = 0.93
  riser.add(sleeve, bullet)
  body.add(tube, band, riser)
  const cap = new THREE.Group()
  const capMat = metal.clone()
  capMat.side = THREE.DoubleSide
  cap.add(mesh(lathe([[0, 0.96], [0.33, 0.96], [0.33, 0.0], [0.352, 0.0], [0.352, 0.975], [0.342, 0.997], [0.3, 1.0], [0, 1.0]]), capMat))
  cap.position.y = 0.97
  product.add(cap)
  const tip = new THREE.Object3D()
  tip.position.set(0, 0.93 + 0.8 - 0.17, 0)
  riser.add(tip)
  const mid = new THREE.Object3D()
  mid.position.set(0, 0.93 + 0.35, 0)
  riser.add(mid)
  const capAnchor = new THREE.Object3D()
  capAnchor.position.set(0, 0.55, 0)
  cap.add(capAnchor)
  const anchors = { tip, bullet: mid, cap: capAnchor, body: at(body, 0, 0.45), band: at(body, 0, 0.93), top: at(product, 0, 2.0), center: at(product, 0, 1.0) }
  const radius = { tip: 0.24, bullet: 0.24, cap: 0.36, body: 0.35, band: 0.36, top: 0.3, center: 0.35 }
  return {
    product, body, parts: { tube, band, sleeve, bullet, cap, riser }, anchors, radius, height: 2.05,
    camera: { az: 18, el: 6, dist: 8.2, y: 1.12, fov: 26 },
    open(tl, t, d) {
      /**
       * 拔盖：先直直往上提 → 往右后方挪（竖屏也放得下，左边留给标注）→ 落到桌面上（落定那一下在 t + 0.95d，可以配一声 thud）。
       * 挪开和落下分开排：一起走的话盖子会斜着穿过正在旋出来的膏体。
       */
      // 提到盖子底边刚好高过合着时的膏体顶（1.73）就够了，提太高会扫过上面的标题
      tl.to(cap.position, { y: 1.85, duration: d * 0.35, ease: 'power2.out' }, t)
      tl.to(cap.rotation, { z: -0.1, duration: d * 0.35, ease: 'power2.out' }, t)
      tl.to(cap.position, { x: 0.55, z: -1.0, duration: d * 0.4, ease: 'power2.inOut' }, t + d * 0.32)
      tl.to(cap.rotation, { z: 0, duration: d * 0.4, ease: 'power2.inOut' }, t + d * 0.32)
      tl.to(cap.position, { y: 0, duration: d * 0.4, ease: 'power2.in' }, t + d * 0.55)
      tl.to(riser.position, { y: 0.5, duration: d * 0.6, ease: 'power2.inOut' }, t + d * 0.38)
      tl.to(riser.rotation, { y: Math.PI * 1.25, duration: d * 0.6, ease: 'power2.inOut' }, t + d * 0.38)
      return t + d
    },
    close(tl, t, d) {
      tl.to(riser.position, { y: 0, duration: d * 0.45, ease: 'power2.inOut' }, t)
      tl.to(riser.rotation, { y: 0, duration: d * 0.45, ease: 'power2.inOut' }, t)
      tl.to(cap.position, { x: 0, y: 2.35, z: 0, duration: d * 0.45, ease: 'power2.inOut' }, t + d * 0.3)
      tl.to(cap.position, { y: 0.97, duration: d * 0.3, ease: 'power3.in' }, t + d * 0.7)
      return t + d
    },
    recolor: bulletMat
  }
}

function at(parent, x, y, z = 0) {
  const a = new THREE.Object3D()
  a.position.set(x, y, z)
  parent.add(a)
  return a
}

function buildBottle(o) {
  const product = new THREE.Group()
  const body = new THREE.Group()
  product.add(body)
  const glass = glassMaterial(o.color)
  const shell = mesh(new RoundedBoxGeometry(1.3, 1.5, 0.64, 6, 0.16), glass)
  shell.position.y = 0.75
  const collar = mesh(lathe([[0, 1.5], [0.2, 1.5], [0.2, 1.62], [0, 1.62]], 64), metalMaterial(o.metal))
  body.add(shell, collar)
  if (o.label) {
    const tag = mesh(new THREE.PlaneGeometry(0.92, 0.38), new THREE.MeshBasicMaterial({ map: labelTexture(o.label, o.labelColor || '#f6ecd9'), transparent: true, toneMapped: false }))
    tag.position.set(0, 0.78, 0.323)
    body.add(tag)
  }
  const cap = new THREE.Group()
  cap.add(mesh(new RoundedBoxGeometry(0.66, 0.56, 0.66, 5, 0.08), metalMaterial(o.metal)))
  cap.children[0].position.y = 0.28
  cap.position.y = 1.6
  product.add(cap)
  const anchors = { body: at(body, 0, 0.75), top: at(product, 0, 2.1), cap: at(cap, 0, 0.28), center: at(product, 0, 1.0), tip: at(body, 0, 1.55), bullet: at(body, 0, 0.75), band: at(body, 0, 1.55) }
  const radius = { body: 0.66, top: 0.35, cap: 0.34, center: 0.66, tip: 0.22, bullet: 0.66, band: 0.22 }
  return {
    product, body, parts: { shell, collar, cap }, anchors, radius, height: 2.2,
    camera: { az: 22, el: 8, dist: 8.4, y: 1.08, fov: 26 },
    open(tl, t, d) {
      tl.to(cap.position, { y: 2.5, duration: d * 0.45, ease: 'power2.out' }, t)
      tl.to(cap.position, { x: 1.25, y: 0, duration: d * 0.5, ease: 'power2.inOut' }, t + d * 0.48)
      return t + d
    },
    close(tl, t, d) {
      tl.to(cap.position, { x: 0, y: 2.5, duration: d * 0.5, ease: 'power2.inOut' }, t)
      tl.to(cap.position, { y: 1.6, duration: d * 0.4, ease: 'power3.in' }, t + d * 0.55)
      return t + d
    },
    recolor: glass,
    recolorKey: 'attenuationColor'
  }
}

function buildJar(o) {
  const product = new THREE.Group()
  const body = new THREE.Group()
  product.add(body)
  const jarMat = o.finish === 'gloss'
    ? glassMaterial(o.jarColor || '#f4e9f0')
    : new THREE.MeshPhysicalMaterial({ color: new THREE.Color(o.jarColor || '#f5eee8'), roughness: 0.38, transmission: 0.55, thickness: 1.2, ior: 1.45, clearcoat: 0.8, clearcoatRoughness: 0.15 })
  const jar = mesh(lathe([[0, 0], [0.74, 0], [0.8, 0.03], [0.82, 0.1], [0.82, 0.58], [0.76, 0.6], [0.7, 0.6], [0.7, 0.1], [0, 0.1]]), jarMat)
  const creamMat = new THREE.MeshPhysicalMaterial({ color: shadeColor(o.color), roughness: 0.55, sheen: 0.4, sheenRoughness: 0.6, sheenColor: new THREE.Color(o.color) })
  const cream = mesh(lathe([[0, 0.5], [0.66, 0.5], [0.7, 0.53], [0.66, 0.555], [0.25, 0.58], [0, 0.585]]), creamMat)
  body.add(jar, cream)
  const lid = new THREE.Group()
  const lidMat = metalMaterial(o.metal)
  lidMat.side = THREE.DoubleSide
  lid.add(mesh(lathe([[0, 0.3], [0.8, 0.3], [0.8, 0.02], [0.86, 0], [0.86, 0.28], [0.84, 0.33], [0.78, 0.35], [0, 0.35]]), lidMat))
  lid.position.y = 0.55
  product.add(lid)
  const anchors = { body: at(body, 0, 0.32), top: at(product, 0, 0.95), cap: at(lid, 0, 0.18), center: at(product, 0, 0.45), tip: at(body, 0, 0.58), bullet: at(body, 0, 0.58), band: at(body, 0, 0.58) }
  const radius = { body: 0.82, top: 0.5, cap: 0.86, center: 0.82, tip: 0.5, bullet: 0.5, band: 0.82 }
  return {
    product, body, parts: { jar, cream, lid }, anchors, radius, height: 1.0,
    // 开盖后盖子放在右后方：取景要把两样都装下
    camera: { az: 20, el: 22, dist: 7.6, y: 0.5, fov: 26 },
    open(tl, t, d) {
      tl.to(lid.position, { y: 1.35, duration: d * 0.45, ease: 'power2.out' }, t)
      tl.to(lid.rotation, { x: -0.5, duration: d * 0.45, ease: 'power2.out' }, t)
      tl.to(lid.position, { x: 1.6, y: 0.2, z: -0.4, duration: d * 0.5, ease: 'power2.inOut' }, t + d * 0.48)
      tl.to(lid.rotation, { x: -1.35, duration: d * 0.5, ease: 'power2.inOut' }, t + d * 0.48)
      return t + d
    },
    close(tl, t, d) {
      tl.to(lid.position, { x: 0, y: 1.35, z: 0, duration: d * 0.5, ease: 'power2.inOut' }, t)
      tl.to(lid.rotation, { x: 0, duration: d * 0.5, ease: 'power2.inOut' }, t)
      tl.to(lid.position, { y: 0.55, duration: d * 0.4, ease: 'power3.in' }, t + d * 0.55)
      return t + d
    },
    recolor: creamMat
  }
}

function buildCompact(o) {
  const product = new THREE.Group()
  const body = new THREE.Group()
  product.add(body)
  const caseMat = metalMaterial(o.metal)
  const base = mesh(lathe([[0, 0], [0.9, 0], [0.95, 0.03], [0.96, 0.1], [0.96, 0.22], [0.86, 0.24], [0.86, 0.14], [0, 0.14]]), caseMat)
  const powderMat = new THREE.MeshPhysicalMaterial({ color: shadeColor(o.color), roughness: 0.85, sheen: 0.5, sheenRoughness: 0.9, sheenColor: new THREE.Color(o.color).lerp(new THREE.Color('#ffffff'), 0.15) })
  const powder = mesh(lathe([[0, 0.14], [0.82, 0.14], [0.82, 0.2], [0.8, 0.205], [0, 0.205]]), powderMat)
  body.add(base, powder)
  // 盖子：绕后沿的铰链翻开，里面一面是镜子
  const hinge = new THREE.Group()
  hinge.position.set(0, 0.24, -0.96)
  const lid = new THREE.Group()
  lid.position.set(0, 0, 0.96)
  const lidMat = caseMat.clone()
  lidMat.side = THREE.DoubleSide
  lid.add(mesh(lathe([[0, 0.02], [0.9, 0.02], [0.96, 0.0], [0.96, 0.1], [0.9, 0.14], [0, 0.15]]), lidMat))
  const mirror = mesh(new THREE.CircleGeometry(0.8, 72), new THREE.MeshPhysicalMaterial({ color: '#ffffff', metalness: 1, roughness: 0.02, envMapIntensity: 1.6 }))
  mirror.rotation.x = Math.PI / 2
  mirror.position.y = 0.015
  lid.add(mirror)
  hinge.add(lid)
  body.add(hinge)
  const anchors = { body: at(body, 0, 0.12), top: at(product, 0, 0.4), cap: at(lid, 0, 0.1), center: at(product, 0, 0.12), tip: at(body, 0, 0.2), bullet: at(body, 0, 0.2), band: at(body, 0, 0.2) }
  const radius = { body: 0.96, top: 0.5, cap: 0.9, center: 0.96, tip: 0.6, bullet: 0.6, band: 0.96 }
  return {
    product, body, parts: { base, powder, lid, mirror, hinge }, anchors, radius, height: 0.5,
    // 翻开后镜面盖竖在后面（高约 2）：看向中间偏上，距离留够
    camera: { az: 0, el: 26, dist: 7.8, y: 0.62, fov: 26 },
    open(tl, t, d) {
      tl.to(hinge.rotation, { x: -1.95, duration: d, ease: 'back.out(1.4)' }, t)
      return t + d
    },
    close(tl, t, d) {
      tl.to(hinge.rotation, { x: 0, duration: d, ease: 'power3.in' }, t)
      return t + d
    },
    recolor: powderMat
  }
}

function buildBox(o) {
  const product = new THREE.Group()
  const body = new THREE.Group()
  product.add(body)
  const boxMat = new THREE.MeshPhysicalMaterial({ color: shadeColor(o.color), roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.3 })
  const box = mesh(new RoundedBoxGeometry(1.4, 1.7, 0.62, 5, 0.04), boxMat)
  box.position.y = 0.85
  body.add(box)
  if (o.label) {
    const tag = mesh(new THREE.PlaneGeometry(1.2, 0.52), new THREE.MeshBasicMaterial({ map: labelTexture(o.label, o.labelColor || '#f3dca8'), transparent: true, toneMapped: false }))
    tag.position.set(0, 0.95, 0.313)
    body.add(tag)
  }
  const trim = mesh(new THREE.BoxGeometry(1.41, 0.05, 0.63), metalMaterial(o.metal))
  trim.position.y = 0.3
  body.add(trim)
  const lid = new THREE.Group()
  const lidMesh = mesh(new RoundedBoxGeometry(1.46, 0.34, 0.68, 5, 0.04), boxMat)
  lidMesh.position.y = 0.17
  lid.add(lidMesh)
  lid.position.y = 1.55
  product.add(lid)
  const anchors = { body: at(body, 0, 0.85), top: at(product, 0, 1.9), cap: at(lid, 0, 0.17), center: at(product, 0, 0.95), tip: at(body, 0, 1.5), bullet: at(body, 0, 0.85), band: at(body, 0, 0.3) }
  const radius = { body: 0.7, top: 0.5, cap: 0.73, center: 0.7, tip: 0.5, bullet: 0.7, band: 0.7 }
  return {
    product, body, parts: { box, lid, trim }, anchors, radius, height: 1.9,
    camera: { az: 28, el: 12, dist: 8.2, y: 0.98, fov: 26 },
    open(tl, t, d) {
      tl.to(lid.position, { y: 2.6, duration: d * 0.5, ease: 'power2.out' }, t)
      tl.to(lid.rotation, { z: 0.35, duration: d * 0.5, ease: 'power2.out' }, t)
      tl.to(lid.position, { x: 1.55, y: 0, duration: d * 0.45, ease: 'power2.inOut' }, t + d * 0.52)
      tl.to(lid.rotation, { z: 0, duration: d * 0.45, ease: 'power2.inOut' }, t + d * 0.52)
      return t + d
    },
    close(tl, t, d) {
      tl.to(lid.position, { x: 0, y: 2.6, duration: d * 0.5, ease: 'power2.inOut' }, t)
      tl.to(lid.position, { y: 1.55, duration: d * 0.4, ease: 'power3.in' }, t + d * 0.55)
      return t + d
    },
    recolor: boxMat
  }
}

const BUILDERS = { lipstick: buildLipstick, bottle: buildBottle, jar: buildJar, compact: buildCompact, box: buildBox }

/** 闪光粒子：三组各自按不同相位闪（每帧只由 t 决定） */
function buildSparkles(count, spread, height, seed) {
  const groups = []
  if (!count) return { group: new THREE.Group(), update() { } }
  const rand = window.MG ? MG.random(seed) : Math.random
  const star = canvasTexture(64, 64, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2)
    gr.addColorStop(0, 'rgba(255,255,255,1)')
    gr.addColorStop(0.25, 'rgba(255,240,220,.8)')
    gr.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = gr
    g.fillRect(0, 0, w, h)
    g.fillStyle = 'rgba(255,255,255,.9)'
    g.fillRect(w / 2 - 1, 4, 2, h - 8)
    g.fillRect(4, h / 2 - 1, w - 8, 2)
  })
  const root = new THREE.Group()
  for (let k = 0; k < 3; k += 1) {
    const n = Math.ceil(count / 3)
    const pos = new Float32Array(n * 3)
    for (let i = 0; i < n; i += 1) {
      const a = rand() * Math.PI * 2
      const r = spread * (0.9 + rand() * 1.1)
      pos[i * 3] = Math.cos(a) * r
      pos[i * 3 + 1] = rand() * height * 1.3
      pos[i * 3 + 2] = Math.sin(a) * r * 0.7 - 0.3
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    const mat = new THREE.PointsMaterial({ size: 0.09 + k * 0.03, map: star, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: new THREE.Color(['#fff4e6', '#ffd9c2', '#ffffff'][k]), opacity: 0 })
    const pts = new THREE.Points(geo, mat)
    root.add(pts)
    groups.push({ pts, mat, phase: k / 3 })
  }
  return {
    group: root,
    update(t, amount) {
      for (const g of groups) {
        const tw = 0.35 + 0.65 * Math.max(0, Math.sin(2 * Math.PI * (t * 0.55 + g.phase)))
        g.mat.opacity = amount * tw
        g.pts.rotation.y = t * 0.05 + g.phase
      }
    }
  }
}

export async function createProduct(target, opts = {}) {
  const type = BUILDERS[opts.type] ? opts.type : 'lipstick'
  if (opts.type && !BUILDERS[opts.type]) warn(`product3d：不认识的 type「${opts.type}」，按口红做（有：${Object.keys(BUILDERS).join(' / ')}）`)
  const o = Object.assign(
    {
      type,
      color: { lipstick: '#b0102b', bottle: '#d98fa6', jar: '#f7ede4', compact: '#e8b9a4', box: '#6b0f1a' }[type],
      finish: 'satin',
      metal: type === 'box' ? 'gold' : type === 'jar' ? 'rose-gold' : 'gold',
      accent: null,
      label: '',
      labelColor: null,
      width: W0(),
      height: H0(),
      backdrop: ['#4a0f1d', '#0c0306'],
      background: 'studio',
      floor: 'shadow',
      sparkles: 36,
      glow: false,
      idle: true,
      x: 0,
      y: 0,
      scale: 1,
      exposure: 1,
      seed: 7
    },
    opts
  )
  let canvas = typeof target === 'string' ? document.querySelector(target) : target
  if (!canvas) throw new Error('createProduct：找不到 ' + target)
  if (!(canvas instanceof HTMLCanvasElement)) {
    const host = canvas
    canvas = document.createElement('canvas')
    host.appendChild(canvas)
  }
  if (!canvas.style.position) Object.assign(canvas.style, { position: 'absolute', left: '0', top: '0' })
  const transparent = o.background === null || o.background === 'transparent'
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: transparent })
  renderer.setPixelRatio(1)
  renderer.setSize(o.width, o.height, false)
  canvas.style.width = `${o.width}px`
  canvas.style.height = `${o.height}px`
  renderer.toneMapping = THREE.NeutralToneMapping !== undefined ? THREE.NeutralToneMapping : THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = o.exposure
  if (transparent) renderer.setClearColor(0x000000, 0)
  const scene = new THREE.Scene()
  if (!transparent) scene.background = radialTexture(o.backdrop[0], o.backdrop[1])
  const pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.035).texture
  pmrem.dispose()

  // 影棚光：主光（左上前）+ 两道轮廓光（左后暖、右后冷）+ 扫光（平时关着）
  const key = new THREE.DirectionalLight(0xffffff, 1.8)
  key.position.set(-3, 4.5, 5)
  const rimL = new THREE.DirectionalLight(0xffd2b8, 2.4)
  rimL.position.set(-5, 2.5, -4)
  const rimR = new THREE.DirectionalLight(0xc8dcff, 2)
  rimR.position.set(5, 3, -3.5)
  const sweepLight = new THREE.DirectionalLight(0xffffff, 0)
  sweepLight.position.set(-6, 2, 4)
  scene.add(key, rimL, rimR, sweepLight)

  const built = BUILDERS[type](o)
  const stage = new THREE.Group()
  stage.position.set(o.x, o.y, 0)
  const floatGroup = new THREE.Group()
  built.product.scale.setScalar(o.scale)
  floatGroup.add(built.product)
  stage.add(floatGroup)
  scene.add(stage)
  // 接触阴影：一张径向渐变的「黑晕」垫在产品下面（跟着漂浮变淡）
  let shadow = null
  if (o.floor !== 'none') {
    const tex = canvasTexture(256, 256, (g, w, h) => {
      const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2)
      gr.addColorStop(0, 'rgba(0,0,0,.62)')
      gr.addColorStop(0.45, 'rgba(0,0,0,.28)')
      gr.addColorStop(1, 'rgba(0,0,0,0)')
      g.fillStyle = gr
      g.fillRect(0, 0, w, h)
    })
    const size = Math.max(1.4, (built.radius.body || 0.5) * 4.2) * o.scale
    shadow = new THREE.Mesh(new THREE.PlaneGeometry(size * (type === 'lipstick' || type === 'bottle' ? 2.6 : 1.6), size), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }))
    shadow.rotation.x = -Math.PI / 2
    shadow.position.set(type === 'lipstick' || type === 'bottle' ? 0.45 : 0, 0.002, 0)
    stage.add(shadow)
  }
  const sparkleAmp = { v: 0 }
  const sparkles = buildSparkles(o.sparkles, Math.max(0.9, (built.radius.body || 0.5) * 2.4) * o.scale, built.height * o.scale, o.seed)
  stage.add(sparkles.group)
  const idleAmp = { v: o.idle ? 1 : 0 }

  const camera = new THREE.PerspectiveCamera(26, o.width / o.height, 0.05, 200)
  const cam0 = Object.assign({}, built.camera, opts.camera || {})
  // 竖屏画面窄：同样的取景距离，产品（和放到一边的盖子）会贴着左右边。按宽高比把距离往后拉，让宽度也放得下
  const aspect = o.width / o.height
  const widthFit = aspect < 0.8 ? 1 + (0.8 - aspect) * 0.8 : 1
  const rig = { az: cam0.az, el: cam0.el, dist: cam0.dist * o.scale * (opts.camera && opts.camera.dist ? 1 : widthFit), x: o.x, y: (cam0.y !== undefined ? cam0.y : 1) * o.scale + o.y, fov: cam0.fov || 26 }
  function updateCamera() {
    const az = rig.az * DEG
    const el = rig.el * DEG
    camera.position.set(rig.x + rig.dist * Math.cos(el) * Math.sin(az), rig.y + rig.dist * Math.sin(el), rig.dist * Math.cos(el) * Math.cos(az))
    camera.lookAt(rig.x, rig.y, 0)
    if (camera.fov !== rig.fov) {
      camera.fov = rig.fov
      camera.updateProjectionMatrix()
    }
  }

  let composer = null
  if (o.glow && !transparent) {
    composer = new EffectComposer(renderer)
    composer.setPixelRatio(1)
    composer.setSize(o.width, o.height)
    composer.addPass(new RenderPass(scene, camera))
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(o.width, o.height), 0.32, 0.45, 0.88))
    composer.addPass(new OutputPass())
  } else if (o.glow) warn('product3d：glow 只在不透明背景下有效（透明叠加层没有辉光）')

  // ── 标注（DOM）──
  const host = canvas.parentElement || document.body
  if (host && getComputedStyle(host).position === 'static') host.style.position = 'relative'
  const callouts = []
  const tmp = new THREE.Vector3()
  const right = new THREE.Vector3()
  function anchorOf(a) {
    if (Array.isArray(a)) {
      const obj = new THREE.Object3D()
      obj.position.set(a[0] || 0, a[1] || 0, a[2] || 0)
      built.product.add(obj)
      return { obj, r: 0 }
    }
    const obj = built.anchors[a] || built.anchors.center
    if (!built.anchors[a]) warn(`product3d.callout：不认识的锚点「${a}」，用 center（有：${Object.keys(built.anchors).join(' / ')}）`)
    return { obj, r: (built.radius[a] || 0.3) * o.scale }
  }
  function toScreen(a, side = 0) {
    const { obj, r } = typeof a === 'object' && a && a.obj ? a : anchorOf(a)
    obj.getWorldPosition(tmp)
    if (side) {
      right.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(side * r)
      tmp.add(right)
    }
    tmp.project(camera)
    return [(tmp.x * 0.5 + 0.5) * o.width, (-tmp.y * 0.5 + 0.5) * o.height]
  }

  function render(t) {
    const idle = idleAmp.v
    floatGroup.position.y = Math.sin((t * 2 * Math.PI) / 3.4) * 0.045 * idle * o.scale
    floatGroup.rotation.y = Math.sin((t * 2 * Math.PI) / 7.2) * 0.07 * idle
    if (shadow) {
      const height = (floatGroup.position.y + built.product.position.y) / Math.max(0.01, o.scale)
      const lift = Math.max(0, height)
      // 产品还在地面以下（从下面升上来的入场）：阴影先不出现 —— 不然那张半透明的黑晕会盖在露出来的下半截上
      const below = height < 0 ? Math.max(0, 1 + height / 0.5) : 1
      shadow.material.opacity = Math.max(0, 1 - lift * 0.9) * below * (built.product.visible ? 1 : 0)
      shadow.scale.setScalar(1 + lift * 0.25)
    }
    sparkles.update(t, sparkleAmp.v)
    updateCamera()
    camera.updateMatrixWorld()
    scene.updateMatrixWorld()
    for (const c of callouts) {
      const [x, y] = toScreen(c.anchor, c.side)
      c.el.style.left = `${x.toFixed(1)}px`
      c.el.style.top = `${y.toFixed(1)}px`
    }
    if (composer) composer.render()
    else renderer.render(scene, camera)
  }

  const api = {
    THREE,
    scene,
    camera,
    renderer,
    product: built.product,
    body: built.body,
    parts: built.parts,
    rig,
    type,
    /** 入场 */
    intro(tl, a = {}) {
      const t = a.at || 0
      const d = a.duration || 1.2
      const p = built.product
      const style = a.style || 'rise'
      if (style === 'drop') {
        tl.fromTo(p.position, { y: 3.2 }, { y: 0, duration: d, ease: 'bounce.out' }, t)
      } else if (style === 'spin') {
        tl.fromTo(p.scale, { x: 0.001, y: 0.001, z: 0.001 }, { x: o.scale, y: o.scale, z: o.scale, duration: d, ease: 'back.out(1.6)' }, t)
        tl.fromTo(p.rotation, { y: -Math.PI * 1.5 }, { y: 0, duration: d, ease: 'power3.out' }, t)
      } else if (style === 'zoom') {
        tl.fromTo(rig, { dist: rig.dist * 2.6 }, { dist: rig.dist, duration: d, ease: 'power3.out' }, t)
      } else {
        tl.fromTo(p.position, { y: -2.6 }, { y: 0, duration: d, ease: 'power3.out' }, t)
        tl.fromTo(p.rotation, { y: -Math.PI * 0.9 }, { y: 0, duration: d * 1.05, ease: 'power3.out' }, t)
      }
      return t + d
    },
    open(tl, a = {}) {
      return built.open(tl, a.at || 0, a.duration || 1.2)
    },
    close(tl, a = {}) {
      return built.close(tl, a.at || 0, a.duration || 1)
    },
    turntable(tl, a = {}) {
      const t = a.at || 0
      const d = a.duration || 3
      tl.to(built.body.rotation, { y: `+=${(a.turns !== undefined ? a.turns : 0.5) * Math.PI * 2}`, duration: d, ease: a.ease || 'sine.inOut' }, t)
      return t + d
    },
    shade(tl, color, a = {}) {
      const t = a.at || 0
      const d = a.duration !== undefined ? a.duration : 0.6
      // 玻璃的吸收色不补偿（它决定的是透过去的颜色，不是受光面）；膏体 / 粉体 / 盒子按显色补偿
      const c = built.recolorKey ? new THREE.Color(color) : shadeColor(color)
      const target = built.recolor[built.recolorKey || 'color']
      tl.to(target, { r: c.r, g: c.g, b: c.b, duration: d, ease: 'power2.inOut' }, t)
      if (built.recolor.sheenColor && built.recolor.sheen > 0) {
        const s = c.clone().lerp(new THREE.Color('#ffffff'), 0.35)
        tl.to(built.recolor.sheenColor, { r: s.r, g: s.g, b: s.b, duration: d, ease: 'power2.inOut' }, t)
      }
      return t + d
    },
    sweep(tl, a = {}) {
      const t = a.at || 0
      const d = a.duration || 1.1
      if (a.color) sweepLight.color.set(a.color)
      tl.fromTo(sweepLight.position, { x: -7 }, { x: 7, duration: d, ease: 'power1.inOut', immediateRender: false }, t)
      tl.fromTo(sweepLight, { intensity: 0 }, { intensity: a.intensity || 5, duration: d * 0.35, ease: 'power1.out', immediateRender: false }, t)
      tl.to(sweepLight, { intensity: 0, duration: d * 0.4, ease: 'power1.in' }, t + d * 0.6)
      return t + d
    },
    camera(tl, to = {}, a = {}) {
      const t = a.at || 0
      const d = a.duration || 1.4
      const vars = {}
      for (const k of ['az', 'el', 'dist', 'x', 'y', 'fov']) if (to[k] !== undefined) vars[k] = to[k]
      tl.to(rig, { ...vars, duration: d, ease: a.ease || 'power2.inOut' }, t)
      return t + d
    },
    hero(tl, a = {}) {
      const t = a.at || 0
      const d = a.duration || 1.6
      tl.to(rig, { dist: rig.dist * (a.push || 0.8), az: `-=${a.swing !== undefined ? a.swing : 10}`, el: '+=2', duration: d, ease: 'power2.inOut' }, t)
      return t + d
    },
    orbit(tl, a = {}) {
      const t = a.at || 0
      const d = a.duration || 3
      tl.to(rig, { az: `+=${a.degrees !== undefined ? a.degrees : 60}`, duration: d, ease: a.ease || 'sine.inOut' }, t)
      return t + d
    },
    sparkle(tl, a = {}) {
      const t = a.at || 0
      const d = a.duration || 0.8
      tl.to(sparkleAmp, { v: a.to !== undefined ? a.to : 1, duration: d, ease: 'power1.out' }, t)
      return t + d
    },
    float(tl, a = {}) {
      tl.to(idleAmp, { v: a.amount !== undefined ? a.amount : 1, duration: a.duration || 0.6 }, a.at || 0)
    },
    /** 标注：点在产品边缘，一根引线 + 标签；位置每帧跟着 3D 锚点走 */
    callout(tl, anchor, text, a = {}) {
      const t = a.at || 0
      const side = a.side === 'left' ? -1 : 1
      const color = a.color || '#f6e7d2'
      const dist = a.distance || 150
      const el = document.createElement('div')
      Object.assign(el.style, { position: 'absolute', left: '-9999px', top: '0', width: '0', height: '0', zIndex: String(a.zIndex || 10), pointerEvents: 'none' })
      const dot = document.createElement('div')
      Object.assign(dot.style, { position: 'absolute', left: '-7px', top: '-7px', width: '14px', height: '14px', borderRadius: '50%', background: color, boxShadow: `0 0 16px 4px ${color}88` })
      const line = document.createElement('div')
      Object.assign(line.style, { position: 'absolute', top: '-1px', height: '2px', width: `${dist}px`, background: `linear-gradient(${side > 0 ? 90 : 270}deg, ${color}, ${color}55)`, transformOrigin: side > 0 ? '0 50%' : '100% 50%', ...(side > 0 ? { left: '0' } : { right: '0' }) })
      const box = document.createElement('div')
      Object.assign(box.style, {
        position: 'absolute', top: '-34px', whiteSpace: 'nowrap', color, font: `700 ${a.size || 36}px/1.2 "Noto Sans SC", "Microsoft YaHei", sans-serif`,
        letterSpacing: '.06em', textShadow: '0 2px 12px rgba(0,0,0,.55)', ...(side > 0 ? { left: `${dist + 14}px` } : { right: `${dist + 14}px`, textAlign: 'right' })
      })
      box.textContent = text
      if (a.sub) {
        const sub = document.createElement('div')
        Object.assign(sub.style, { font: `500 ${Math.round((a.size || 36) * 0.64)}px/1.45 "Noto Sans SC", sans-serif`, opacity: '.78', letterSpacing: '.14em' })
        sub.textContent = a.sub
        box.appendChild(sub)
      }
      el.append(line, dot, box)
      host.appendChild(el)
      const item = { el, anchor: anchorOf(anchor), side }
      callouts.push(item)
      tl.fromTo(dot, { scale: 0 }, { scale: 1, duration: 0.3, ease: 'back.out(3)' }, t)
      tl.fromTo(line, { scaleX: 0 }, { scaleX: 1, duration: 0.45, ease: 'power3.out' }, t + 0.08)
      tl.fromTo(box, { opacity: 0, x: side * -18 }, { opacity: 1, x: 0, duration: 0.45, ease: 'power3.out' }, t + 0.25)
      if (a.out !== undefined) tl.to([dot, line, box], { opacity: 0, duration: 0.3 }, a.out)
      return el
    },
    toScreen(a) {
      updateCamera()
      camera.updateMatrixWorld()
      scene.updateMatrixWorld()
      return toScreen(a)
    },
    render
  }
  if (window.MG) MG.onRender((t) => render(t))
  render(0)
  window.MGKit = window.MGKit || {}
  window.MGKit.product3d = { createProduct }
  return api
}

if (typeof window !== 'undefined') {
  window.MGKit = window.MGKit || {}
  window.MGKit.product3d = { createProduct }
}
