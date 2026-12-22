/**
 * MGKit.globe3d —— 三维地球（three.js，ES 模块）：卫星图 / 夜景灯光 / 暗色数据风 / 点阵科技风，大气辉光，国家 / 省份高亮，飞线，标记，镜头飞到某地。
 *
 *   <script src="kb-mg://lib/d3/dist/d3.min.js"></script>                     （边界、高亮、点阵要）
 *   <script src="kb-mg://lib/topojson/dist/topojson-client.min.js"></script>
 *   <script src="kb-mg://lib/topojson-server/dist/topojson-server.min.js"></script>
 *   <script src="kb-mg://lib/mg/kit/geo.js"></script>                          （中文国名 / 中国标准画法；可选但推荐）
 *   <script src="kb-mg://lib/gsap/dist/gsap.min.js"></script>
 *   <canvas id="globe"></canvas>
 *   <script type="module">
 *     import { createGlobe } from 'kb-mg://lib/mg/kit/globe3d.js'
 *     const globe = await createGlobe('#globe', { style: 'day', lon: 60, lat: 20, distance: 3.4 })
 *     const tl = gsap.timeline({ paused: true })
 *     globe.flyTo(tl, { lon: 116.4, lat: 39.9, distance: 2.2 }, { at: 0.3, duration: 2.4 })
 *     globe.highlight(tl, '中国', { color: '#ff5a4f', at: 1.6 })
 *     globe.arc(tl, [116.4, 39.9], [2.35, 48.85], { at: 2.8, duration: 1.6 })
 *     globe.marker([116.4, 39.9], { label: '北京', at: 2.6, tl })
 *     MG.add(tl)
 *   </script>
 *
 * createGlobe(canvas 或容器, 选项)（异步）：
 *   style：'day' 卫星图（NASA Blue Marble）/ 'night' 夜景灯光 / 'dark' 暗色数据风（陆地 + 边界）/ 'dots' 点阵科技风 / 'paper' 浅色纸感
 *   lon / lat / distance（镜头初始位置，distance 以地球半径计，2 = 很近，4 = 全球）、fov、background（null = 透明）、
 *   atmosphere / atmosphereColor、borders / borderColor、graticule（经纬网）、stars、landColor / oceanColor / dotColor、
 *   standardChina（默认自动：装了 china 数据包就用中国标准画法）、tilt（地轴倾斜的视觉角度）
 * 合规：国界线（dark / paper 风格）和高亮中国 / 印度都要 china 数据包（自动用中国标准画法）；没装时只画海岸线，高亮中国 / 印度会报错
 * 每帧由 MG.onRender 自动绘制（不用自己调 renderer.render）；DOM 标签插在 canvas 的父元素里，别的文字层 z-index 设高一点
 * globe.flyTo(tl, { lon, lat, distance }, { at, duration, ease, hop })   镜头飞过去（远距离自动先拉远再推近）
 * globe.spin(tl, { at, duration, speed: 度/秒 })                       自转（其实是镜头绕着转）
 * globe.highlight(tl, 名字 / 要素 / 要素数组, { color, at, duration, outline, opacity }) → 图层（淡入；再 tl.to(图层.material, { opacity: 0 }) 淡出）
 * globe.arc(tl, [经, 纬], [经, 纬], { color, width, height, at, duration, trail, head }) → 飞线（逐段画出，线头发光）
 * globe.marker([经, 纬], { color, size, pulse, label, tl, at }) → 标记（脉冲环 + 跟着转的 DOM 标签）
 * globe.label([经, 纬], '文字', { tl, at, size, color }) / globe.toScreen([经, 纬]) → [x, y, 可见]
 * globe.THREE / scene / camera / renderer / group（地球及其上的一切都在 group 里）
 */
import * as THREE from 'three'

const DEG = Math.PI / 180
const W0 = () => (window.MG && MG.config.width) || 1920
const H0 = () => (window.MG && MG.config.height) || 1080

/** 经纬度 → 单位球面坐标（和 SphereGeometry 默认的贴图方向一致：经度 -180 在 -X，0 在 +X，90 在 -Z） */
export function lonLatToVec(lon, lat, r = 1) {
  const cl = Math.cos(lat * DEG)
  return new THREE.Vector3(r * cl * Math.cos(lon * DEG), r * Math.sin(lat * DEG), -r * cl * Math.sin(lon * DEG))
}

function dotTexture(color = '#ffffff', soft = 0.35) {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  gr.addColorStop(0, color)
  gr.addColorStop(1 - soft, color)
  gr.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = gr
  g.beginPath()
  g.arc(32, 32, 32, 0, Math.PI * 2)
  g.fill()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}
function glowTexture(color) {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  gr.addColorStop(0, 'rgba(255,255,255,1)')
  gr.addColorStop(0.18, color)
  gr.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = gr
  g.fillRect(0, 0, 128, 128)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** 在等距圆柱画布上画要素（d3.geoPath 负责跨 180° 经线的裁切） */
function equirectCanvas(w, h) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')
  const d3 = window.d3
  const proj = d3.geoEquirectangular().translate([w / 2, h / 2]).scale(w / (2 * Math.PI))
  const path = d3.geoPath(proj, ctx)
  return { c, ctx, path }
}

/** 国家数据：有 geo.js 就用它（装了 china 数据包自动是中国标准画法）；standard = false 时只能画海陆轮廓 */
async function loadWorld(standardChina) {
  const K = window.MGKit && window.MGKit.geo
  if (K) {
    const w = await K.world('50m', { standard: standardChina !== false })
    return { countries: w.countries, land: w.land, southSea: w.southSea, standard: w.standard }
  }
  if (!window.topojson || !window.topojson.feature) throw new Error('globe3d 画边界 / 高亮要先引入 topojson-client（最好再引入 geo.js）')
  const t = await (await fetch('kb-mg://lib/world-atlas/countries-50m.json')).json()
  return { countries: window.topojson.feature(t, t.objects.countries).features, land: window.topojson.feature(t, t.objects.land), southSea: null, standard: false }
}
const warnOnce = (msg) => (window.MG && MG.warn ? MG.warn(msg) : console.warn(msg))
/** 没有标准画法时不能画的：中国（含台湾 / 港澳）、印度（Natural Earth 的印度含藏南） */
const NEEDS_STANDARD = new Set(['156', '158', '344', '446', '356'])

const STYLES = {
  day: { ocean: null, land: null, border: 'rgba(255,255,255,.55)', atmosphere: '#5fb4ff', borders: false, stars: true, background: '#02040a' },
  night: { ocean: null, land: null, border: 'rgba(255,214,140,.35)', atmosphere: '#3a7bd5', borders: false, stars: true, background: '#010206' },
  dark: { ocean: '#0a1628', land: '#1c3354', border: '#4d7fb8', atmosphere: '#3d8bff', borders: true, stars: true, background: '#03060d' },
  dots: { ocean: '#050b16', land: null, dot: '#58c7ff', border: 'rgba(88,199,255,.35)', atmosphere: '#2f86ff', borders: false, stars: true, background: '#02050b' },
  paper: { ocean: '#dfe6ea', land: '#f6f1e6', border: '#8c7b66', atmosphere: '#ffffff', borders: true, stars: false, background: '#efe9dd' }
}

export async function createGlobe(target, opts = {}) {
  const style = STYLES[opts.style] ? opts.style : 'day'
  const S = Object.assign({}, STYLES[style])
  const o = Object.assign({
    width: W0(), height: H0(), lon: 105, lat: 25, distance: 3.2, fov: 32, tilt: 0,
    atmosphere: true, atmosphereColor: S.atmosphere, borders: S.borders, borderColor: S.border, graticule: style === 'dark' || style === 'dots',
    stars: S.stars, background: S.background, landColor: S.land, oceanColor: S.ocean, dotColor: S.dot || '#58c7ff', dotSize: 1, standardChina: 'auto',
    texture: null, textureRes: 4096
  }, opts)
  let canvas = typeof target === 'string' ? document.querySelector(target) : target
  if (!canvas) throw new Error('createGlobe：找不到 ' + target)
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
  if (transparent) renderer.setClearColor(0x000000, 0)
  const scene = new THREE.Scene()
  if (!transparent) scene.background = new THREE.Color(o.background)
  const camera = new THREE.PerspectiveCamera(o.fov, o.width / o.height, 0.01, 200)
  const group = new THREE.Group()
  scene.add(group)
  const needData = o.borders || o.landColor || style === 'dots' || style === 'dark' || style === 'paper'

  // ── 地球本体 ──
  const geo = new THREE.SphereGeometry(1, 160, 120)
  const loader = new THREE.TextureLoader()
  let earthMat
  // 国家数据：画边界 / 陆地要用；卫星图风格也先载好，highlight('中国') 这种按名字查要用
  const canLoad = window.d3 && ((window.MGKit && window.MGKit.geo) || (window.topojson && window.topojson.feature))
  if (needData && !canLoad) throw new Error(`globe3d 的 ${style} 风格要先引入 d3 + topojson-client（推荐再加 geo.js）`)
  const world = canLoad ? await loadWorld(o.standardChina === 'auto' ? undefined : o.standardChina) : null
  if (style === 'day' || style === 'night' || o.texture) {
    const url = o.texture || `kb-mg://lib/mg/assets/earth/earth-${style === 'night' ? 'night' : 'day'}.jpg`
    const tex = await loader.loadAsync(url)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 8
    if (style === 'night') earthMat = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.25, 1.2, 1.1) })
    else earthMat = new THREE.MeshPhongMaterial({ map: tex, specular: new THREE.Color('#1c2a38'), shininess: 14 })
  } else {
    // 数据风：海洋底色 + 陆地（按国家画，边界线另画一层）
    const { c, ctx, path } = equirectCanvas(o.textureRes, o.textureRes / 2)
    ctx.fillStyle = o.oceanColor || '#0a1628'
    ctx.fillRect(0, 0, c.width, c.height)
    if (world && o.landColor) {
      ctx.fillStyle = o.landColor
      ctx.beginPath()
      path(world.land)
      ctx.fill()
    }
    const tex = new THREE.CanvasTexture(c)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 8
    earthMat = new THREE.MeshBasicMaterial({ map: tex })
  }
  const earth = new THREE.Mesh(geo, earthMat)
  group.add(earth)
  // 光：跟着镜头的主光（被看的那一面总是亮的）+ 环境光
  const ambient = new THREE.AmbientLight(0xffffff, style === 'day' ? 0.55 : 1)
  scene.add(ambient)
  const sun = new THREE.DirectionalLight(0xffffff, style === 'day' ? 2.4 : 0)
  scene.add(sun)

  // ── 边界 / 经纬网 ──
  if (world && o.borders) {
    const { c, ctx, path } = equirectCanvas(o.textureRes, o.textureRes / 2)
    ctx.strokeStyle = o.borderColor
    ctx.lineWidth = o.textureRes / 2600
    ctx.lineJoin = 'round'
    if (world.standard) {
      for (const f of world.countries) {
        ctx.beginPath()
        path(f)
        ctx.stroke()
      }
      // 南海诸岛十段线：和国界同色的实心短段
      if (world.southSea) {
        ctx.fillStyle = o.borderColor
        ctx.beginPath()
        path(world.southSea)
        ctx.fill()
      }
    } else {
      // 没有标准画法：只描海岸线，不画国界
      warnOnce('globe3d：没装 china 数据包，地球上只画海岸线、不画国界（世界地图里的中国 / 印度边界不是标准画法）')
      ctx.beginPath()
      path(world.land)
      ctx.stroke()
    }
    const tex = new THREE.CanvasTexture(c)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 8
    const m = new THREE.Mesh(new THREE.SphereGeometry(1.0015, 160, 120), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }))
    group.add(m)
  }
  if (o.graticule) {
    const pts = []
    const r = 1.001
    for (let lon = -180; lon < 180; lon += 15) for (let lat = -80; lat < 80; lat += 2) pts.push(lonLatToVec(lon, lat, r), lonLatToVec(lon, lat + 2, r))
    for (let lat = -75; lat <= 75; lat += 15) for (let lon = -180; lon < 180; lon += 2) pts.push(lonLatToVec(lon, lat, r), lonLatToVec(lon + 2, lat, r))
    const g = new THREE.BufferGeometry().setFromPoints(pts)
    group.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: new THREE.Color(o.borderColor.startsWith('rgba') ? '#4d7fb8' : o.borderColor), transparent: true, opacity: 0.22, depthWrite: false })))
  }
  // ── 点阵陆地 ──
  if (style === 'dots' && world) {
    const mask = equirectCanvas(1440, 720)
    mask.ctx.fillStyle = '#fff'
    mask.ctx.beginPath()
    mask.path(world.land)
    mask.ctx.fill()
    const data = mask.ctx.getImageData(0, 0, 1440, 720).data
    const pos = []
    const step = 0.9
    for (let lat = -84; lat <= 84; lat += step) {
      const n = Math.max(1, Math.round((360 * Math.cos(lat * DEG)) / step))
      for (let i = 0; i < n; i++) {
        const lon = -180 + (i + 0.5) * (360 / n)
        const px = Math.min(1439, Math.floor(((lon + 180) / 360) * 1440))
        const py = Math.min(719, Math.floor(((90 - lat) / 180) * 720))
        if (data[(py * 1440 + px) * 4 + 3] > 100) {
          const v = lonLatToVec(lon, lat, 1.003)
          pos.push(v.x, v.y, v.z)
        }
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    const pm = new THREE.PointsMaterial({ size: 0.0155 * o.dotSize, map: dotTexture(o.dotColor, 0.2), color: 0xffffff, transparent: true, depthWrite: false, sizeAttenuation: true })
    group.add(new THREE.Points(g, pm))
  }
  // ── 大气辉光（背面大球 + 正面边缘） ──
  if (o.atmosphere) {
    const col = new THREE.Color(o.atmosphereColor)
    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(1.16, 96, 72),
      new THREE.ShaderMaterial({
        uniforms: { color: { value: col } },
        vertexShader: 'varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position,1.0); vP = p.xyz; gl_Position = projectionMatrix * p; }',
        fragmentShader: 'uniform vec3 color; varying vec3 vN; varying vec3 vP; void main(){ float d = dot(normalize(-vP), vN); float i = pow(clamp(0.62 + d, 0.0, 1.0), 5.0); gl_FragColor = vec4(color, 1.0) * i * 1.1; }',
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false
      })
    )
    scene.add(halo)
    const rim = new THREE.Mesh(
      new THREE.SphereGeometry(1.004, 96, 72),
      new THREE.ShaderMaterial({
        uniforms: { color: { value: col } },
        vertexShader: 'varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position,1.0); vP = p.xyz; gl_Position = projectionMatrix * p; }',
        fragmentShader: 'uniform vec3 color; varying vec3 vN; varying vec3 vP; void main(){ float d = 1.0 - max(dot(normalize(-vP), vN), 0.0); gl_FragColor = vec4(color, 1.0) * pow(d, 3.2) * 0.9; }',
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false
      })
    )
    group.add(rim)
  }
  // ── 星空 ──
  if (o.stars && !transparent) {
    const rnd = window.MG ? MG.random(77) : Math.random
    const pos = []
    for (let i = 0; i < 2600; i++) {
      const u = rnd() * 2 - 1
      const a = rnd() * Math.PI * 2
      const s = Math.sqrt(1 - u * u)
      const r = 60 + rnd() * 30
      pos.push(Math.cos(a) * s * r, u * r, Math.sin(a) * s * r)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    scene.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 0.22, map: dotTexture('#ffffff', 0.5), transparent: true, opacity: 0.75, depthWrite: false })))
  }

  // ── 镜头 ──
  const cam = { lon: o.lon, lat: o.lat, distance: o.distance, tilt: o.tilt }
  const updateCamera = () => {
    const lat = Math.max(-85, Math.min(85, cam.lat))
    const p = lonLatToVec(cam.lon, lat, cam.distance)
    camera.position.copy(p)
    camera.up.set(0, 1, 0)
    camera.lookAt(0, 0, 0)
    if (cam.tilt) camera.rotateZ(cam.tilt * DEG)
    // 主光在镜头左上方一点
    sun.position.copy(lonLatToVec(cam.lon - 28, lat + 22, 10))
  }

  // ── 标签（DOM，跟着 3D 点走） ──
  const host = canvas.parentElement || document.body
  const labels = []
  const tmp = new THREE.Vector3()
  const toScreen = (lonlat, r = 1.01) => {
    const v = lonLatToVec(lonlat[0], lonlat[1], r).applyMatrix4(group.matrixWorld)
    const n = v.clone().normalize()
    const vis = n.dot(tmp.copy(camera.position).normalize()) > 0.12
    v.project(camera)
    return [((v.x + 1) / 2) * o.width, ((1 - v.y) / 2) * o.height, vis]
  }
  const pulses = []
  const arcs = []
  let hlCount = 0

  const api = {
    THREE,
    scene,
    camera,
    renderer,
    group,
    earth,
    world,
    cam,
    lonLatToVec,
    toScreen,
    /** 镜头飞到某地：远距离时先拉远再推近（hop），经度走近路 */
    flyTo(tl, to, fopts) {
      const f = Object.assign({ at: 0, duration: 2, ease: 'power2.inOut', hop: null }, fopts)
      const p = { k: 0 }
      let from = null
      tl.to(p, {
        k: 1,
        duration: f.duration,
        ease: 'none',
        immediateRender: false,
        onStart: () => {
          from = Object.assign({}, cam)
        },
        onUpdate: () => {
          if (!from) from = Object.assign({}, cam)
          const e = window.gsap.parseEase(f.ease)(p.k)
          let dl = (to.lon ?? from.lon) - from.lon
          dl = ((((dl + 180) % 360) + 360) % 360) - 180
          const tLat = to.lat ?? from.lat
          const tDist = to.distance ?? from.distance
          const ang = Math.acos(Math.max(-1, Math.min(1, lonLatToVec(from.lon, from.lat).dot(lonLatToVec(from.lon + dl, tLat))))) / DEG
          const hop = f.hop ?? (ang > 25 ? Math.min(1.6, ang / 90) : 0)
          cam.lon = from.lon + dl * e
          cam.lat = from.lat + (tLat - from.lat) * e
          cam.distance = from.distance + (tDist - from.distance) * e + Math.sin(Math.PI * e) * hop
          if (to.tilt !== undefined) cam.tilt = from.tilt + (to.tilt - from.tilt) * e
        }
      }, f.at)
      return f.at + f.duration
    },
    spin(tl, sopts) {
      const s = Object.assign({ at: 0, duration: 3, speed: 12 }, sopts)
      tl.to(cam, { lon: `-=${s.speed * s.duration}`, duration: s.duration, ease: 'none', immediateRender: false }, s.at)
      return s.at + s.duration
    },
    /** 高亮：名字（经 MGKit.geo 查：国家中文名 / ISO 码 / 省名）、要素或要素数组 */
    highlight(tl, what, hopts) {
      const h = Object.assign({ color: '#ffcf3a', opacity: 0.85, outline: '#ffffff', outlineWidth: 2.2, at: 0, duration: 0.6, res: 4096 }, hopts)
      const K = window.MGKit && window.MGKit.geo
      let feats = what
      if (typeof what === 'string') {
        let f = null
        if (world) f = world.countries.find((x) => x.properties && (x.properties.zh === what || x.properties.name === what || x.properties.iso2 === what))
        if (!f && K) {
          try {
            f = K.country(what)
          } catch (e) { }
          if (!f) {
            try {
              f = K.province(what)
            } catch (e) { }
          }
        }
        if (!f) throw new Error(`globe.highlight：找不到「${what}」（国家用中文名 / 英文名 / ISO 两位码；省份要先 await MGKit.geo.china()）`)
        feats = [f]
      }
      if (!Array.isArray(feats)) feats = [feats]
      if (!(world && world.standard)) {
        const bad = feats.find((f) => f && NEEDS_STANDARD.has(String(f.id)))
        if (bad) throw new Error(`globe.highlight：「${(bad.properties && (bad.properties.zh || bad.properties.name)) || what}」的边界要用中国标准画法——先征得用户同意，用 mg_data 装 china 数据包`)
      }
      const { c, ctx, path } = equirectCanvas(h.res, h.res / 2)
      ctx.fillStyle = h.color
      ctx.strokeStyle = h.outline
      ctx.lineWidth = (h.outlineWidth * h.res) / 4096
      ctx.lineJoin = 'round'
      for (const f of feats) {
        ctx.beginPath()
        path(f)
        ctx.fill()
        if (h.outline) ctx.stroke()
      }
      const tex = new THREE.CanvasTexture(c)
      tex.colorSpace = THREE.SRGBColorSpace
      tex.anisotropy = 8
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false })
      // 每层半径略有不同，叠在一起不闪（z-fighting）
      hlCount += 1
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(1.002 + hlCount * 0.0004, 160, 120), mat)
      mesh.renderOrder = 2 + hlCount
      group.add(mesh)
      if (tl) tl.to(mat, { opacity: h.opacity, duration: h.duration, ease: 'power2.out', immediateRender: false }, h.at)
      else mat.opacity = h.opacity
      return mesh
    },
    /** 飞线：大圆弧抬离地面，逐段画出；trail = 只显示一段「流星」 */
    arc(tl, from, to, aopts) {
      const a = Object.assign({ color: '#ffd23a', width: 0.006, height: null, at: 0, duration: 1.6, ease: 'power2.inOut', trail: false, head: true, segments: 200 }, aopts)
      const va = lonLatToVec(from[0], from[1])
      const vb = lonLatToVec(to[0], to[1])
      const ang = va.angleTo(vb)
      const hgt = a.height ?? Math.max(0.03, Math.min(0.3, ang * 0.18))
      const pts = []
      for (let i = 0; i <= 96; i++) {
        const t = i / 96
        const v = new THREE.Vector3().copy(va).lerp(vb, t).normalize()
        // 球面插值（lerp 再归一化在大角度时不均匀，用 slerp 公式）
        if (ang > 1e-6) {
          const s = Math.sin(ang)
          v.copy(va).multiplyScalar(Math.sin((1 - t) * ang) / s).add(tmp.copy(vb).multiplyScalar(Math.sin(t * ang) / s))
        }
        v.multiplyScalar(1.002 + hgt * Math.sin(Math.PI * t))
        pts.push(v)
      }
      const curve = new THREE.CatmullRomCurve3(pts)
      const radial = 8
      const tg = new THREE.TubeGeometry(curve, a.segments, a.width, radial, false)
      const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(a.color), transparent: true, opacity: 0.95, depthWrite: false })
      const tube = new THREE.Mesh(tg, mat)
      tg.setDrawRange(0, 0)
      group.add(tube)
      let head = null
      if (a.head) {
        head = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(a.color), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
        head.scale.setScalar(a.width * 9)
        head.visible = false
        group.add(head)
      }
      const per = radial * 6
      const obj = { tube, head, curve, material: mat }
      const p = { k: 0 }
      if (tl) {
        tl.to(p, {
          k: 1,
          duration: a.duration,
          ease: a.ease,
          immediateRender: false,
          onUpdate: () => {
            const n = Math.floor(p.k * a.segments)
            if (a.trail) {
              const len = Math.floor(a.segments * (typeof a.trail === 'number' ? a.trail : 0.28))
              const s = Math.max(0, n - len)
              tg.setDrawRange(s * per, (n - s) * per)
            } else tg.setDrawRange(0, n * per)
            if (head) {
              head.visible = p.k > 0 && p.k < 1
              head.position.copy(curve.getPointAt(Math.min(1, p.k)))
            }
          }
        }, a.at)
      } else tg.setDrawRange(0, a.segments * per)
      arcs.push(obj)
      return obj
    },
    /** 标记：圆点 + 向外扩散的脉冲环；label 文字跟着转（转到背面自动隐藏） */
    marker(lonlat, mopts) {
      const m = Object.assign({ color: '#ff5a4f', size: 0.018, pulse: true, label: null, tl: null, at: 0, labelSize: 30, labelColor: '#ffffff' }, mopts)
      const n = lonLatToVec(lonlat[0], lonlat[1]).normalize()
      const g = new THREE.Group()
      g.position.copy(n.clone().multiplyScalar(1.004))
      g.lookAt(n.clone().multiplyScalar(2))
      const dot = new THREE.Mesh(new THREE.CircleGeometry(m.size, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(m.color), transparent: true, depthWrite: false }))
      g.add(dot)
      let ring = null
      if (m.pulse) {
        ring = new THREE.Mesh(new THREE.RingGeometry(m.size * 1.1, m.size * 1.5, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(m.color), transparent: true, depthWrite: false, side: THREE.DoubleSide }))
        g.add(ring)
        pulses.push({ ring, phase: pulses.length * 0.37, start: m.tl ? m.at : 0 })
      }
      group.add(g)
      let lab = null
      if (m.label) lab = api.label(lonlat, m.label, { size: m.labelSize, color: m.labelColor, tl: m.tl, at: m.at, dy: -m.labelSize * 0.9 })
      if (m.tl) {
        g.scale.setScalar(0.0001)
        m.tl.to(g.scale, { x: 1, y: 1, z: 1, duration: 0.45, ease: 'back.out(2.5)', immediateRender: false }, m.at)
      }
      return { group: g, dot, ring, label: lab }
    },
    label(lonlat, text, lopts) {
      const l = Object.assign({ size: 30, color: '#ffffff', tl: null, at: 0, dx: 0, dy: -26, weight: 800, font: '"Noto Sans SC","Microsoft YaHei",sans-serif', bg: 'rgba(8,12,22,.55)' }, lopts)
      const d = document.createElement('div')
      Object.assign(d.style, { position: 'absolute', left: '0', top: '0', transform: 'translate(-9999px,0)', whiteSpace: 'nowrap', font: `${l.weight} ${l.size}px ${l.font}`, color: l.color, padding: `${l.size * 0.12}px ${l.size * 0.4}px`, borderRadius: `${l.size * 0.3}px`, background: l.bg, textShadow: '0 2px 6px rgba(0,0,0,.6)', pointerEvents: 'none', zIndex: '10' })
      d.textContent = text
      host.appendChild(d)
      const item = { el: d, lonlat, dx: l.dx, dy: l.dy, alpha: l.tl ? 0 : 1 }
      if (l.tl) l.tl.to(item, { alpha: 1, duration: 0.35, immediateRender: false }, l.at + 0.1)
      labels.push(item)
      return d
    },
    render(t) {
      updateCamera()
      // 标签投影要用这一帧的相机矩阵（renderer.render 里才会更新；预览是跳着渲染的，不先更新会差好几秒的位置）
      camera.updateMatrixWorld()
      group.updateMatrixWorld()
      for (const p of pulses) {
        if (t < p.start) {
          p.ring.visible = false
          continue
        }
        const k = ((t - p.start) * 0.8 + p.phase) % 1
        p.ring.visible = true
        p.ring.scale.setScalar(1 + k * 2.6)
        p.ring.material.opacity = (1 - k) * 0.9
      }
      for (const it of labels) {
        const [x, y, vis] = toScreen(it.lonlat)
        const w = it.el.offsetWidth
        it.el.style.transform = `translate(${(x - w / 2 + it.dx).toFixed(1)}px, ${(y - it.el.offsetHeight / 2 + it.dy).toFixed(1)}px)`
        it.el.style.opacity = vis ? String(it.alpha) : '0'
      }
      renderer.render(scene, camera)
    }
  }
  updateCamera()
  if (window.MG) MG.onRender((t) => api.render(t))
  api.render(0)
  window.MGKit = window.MGKit || {}
  window.MGKit.globe3d = { createGlobe, lonLatToVec }
  return api
}

if (typeof window !== 'undefined') {
  window.MGKit = window.MGKit || {}
  window.MGKit.globe3d = { createGlobe, lonLatToVec }
}
