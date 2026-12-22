/**
 * MGKit.saas3d —— 三维产品镜头（three.js，ES 模块）：SaaS / App 发布片那种「真设备 + 真截图 + 电影镜头」的画面。**程序建模，不要模型文件**。
 *
 * 画面质感来自一条后期链（每帧）：
 *   多重采样渲染 →（可选）子帧累积运动模糊（同一帧在快门时间里取几个时刻叠起来）→ 按深度算的散景景深（金角螺旋采样，前景 / 背景都糊）
 *   → 辉光（屏幕亮处、金属高光）→ 暗角 + 颗粒 + 一点色差 → 色调映射输出。
 * 环境反射是一间黑屋子里的几条长灯箱：直接看是黑的，只在金属边框、玻璃上反出细长的高光（暗场产品片的打法）。
 *
 *   <script src="kb-mg://lib/gsap/dist/gsap.min.js"></script>
 *   <canvas id="gl"></canvas>
 *   <script type="module">
 *     import { createStudio } from 'kb-mg://lib/mg/kit/saas3d.js'
 *     const S = await createStudio('#gl', { look: 'dark', dof: { aperture: 1 }, blur: 6 })
 *     const phone = await S.phone({ screen: 'kb-mg://lib/mg/assets/saas/phone-home.png', finish: 'titanium' })
 *     const tl = S.timeline()                                     // 已经 MG.add 过；运动模糊按它取子帧
 *     S.camera({ pos: [0.9, 0.2, 1.1], target: [0.1, 0.4, 0], fov: 22 })          // 起始机位（立刻生效）
 *     S.cameraTo(tl, { pos: [0.5, 0.35, 0.8], target: [0.05, 0.45, 0] }, { at: 0, duration: 4, ease: 'sine.inOut' })
 *     S.focusOn(tl, phone.anchor('top'), { at: 0, duration: 4 })   // 焦点一直跟着这个点
 *   </script>
 *
 * createStudio(canvas | 选择器, 选项)（异步）：
 *   look：'dark'（默认，近黑底 + 灯箱反射）/ 'light'（浅灰白底 + 柔光，Apple 浅色发布片）/ 'void'（纯黑，只有设备自己亮）
 *   background：底色（默认按 look）；glow：辉光强度 0–2（默认 0.6）；grain：颗粒 0–1（默认 0.35）；vignette：暗角 0–1（默认 0.55）
 *   dof：false 关 / { aperture 光圈（默认 1，越大越糊）, maxBlur 最大模糊半径（像素，默认 22）, focus 对焦距离（米，默认 = 机位到目标点） }
 *   blur：运动模糊子帧数（默认 6，1 = 关；画面里没东西在快速动时程序自动只取 1 帧）；shutter：快门（占一帧的比例，默认 0.5）
 *   exposure：曝光（默认 1）；base：模板原始时长（秒）——场景时长和它不一样时整体变速（0.5–2 倍，音效时间一起换算）
 *
 * 设备（都是异步，返回 { group, screen, anchor(name), setScreen(url), live(draw) }）：
 *   S.phone({ screen, finish: 'titanium' 深空钛 / 'natural' 原色钛 / 'steel' 抛光钢 / 'white' / 'black', x, y, z, rotY, rotX, rotZ, scale })
 *   S.laptop({ screen, open: 0–1 开合（默认 1 ≈ 后仰 12°，dev.lid.open 可动画）, finish: 'space' 深空黑 / 'silver', … })
 *   S.panel({ screen, width, height（不写按截图比例）, radius, thickness, frame: 'mac' | 'browser' | 'none', glass: true, … }) —— 悬浮的屏幕板
 *   screen = 图片地址（kb-mg://lib/mg/assets/saas/…、MG.asset('名字') 拿到的用户截图）；crop = [x, y, w, h]（0..1，只用截图的一块）；
 *   scroll = 0..1（长截图在屏幕里往下滚到哪，可以动画：tl.to(dev.screen, { scroll: 1 })）
 *   截图比屏幕宽：裁掉两边居中；比屏幕瘦高：按宽度铺满从上往下显示（fit: 'stretch' 拉满）
 *   换屏：await dev.screen.next(url) 预载，tl.to(dev.screen, { mix: 1 }) 交叉淡化；亮度 tl.to(dev.screen, { brightness: 2 })
 * 浮层：S.layer(dev, { rect | imageRect, screen?, crop?, radius: 'pill' | 0..0.5, thickness, hole: '#底色' | false, shadow, on: 另一个浮层 })
 *   屏幕上的一块 UI 变成独立一层，tl.to(layer, { lift: 0.05 }) 浮起来（原位置压暗 + 软投影只落在屏幕上）；一块屏幕最多 4 个
 * 镜头：S.shot(tl, { at, duration, from: {pos,target,fov,aperture}, to: {…}, ease }) —— 一个镜头（at > 0 自动记成剪切点，运动模糊不跨镜头）
 *   S.cameraTo；S.focusOn(tl, 点, { at, duration }) —— duration > 0 = 从上一个焦点平滑拉焦；S.apertureTo；S.cut(at)；S.show(tl, dev, at, 显示?)
 * 其他：S.floor({ reflect, radius }) 黑镜面台倒影；S.track(obj) 自己加的物体也参与运动模糊判断；S.background(颜色)；S.onFrame(fn)
 * 动画：tl.to(dev.group.position / rotation / scale, …)；S.light.key / rim
 * 3D 点投到画面：S.toScreen([x, y, z] | anchor) → [px, py]（DOM 文字、标注跟着设备走用它）
 * 示例：saas3d-phone-macro（手机微距 + UI 浮层）/ saas3d-laptop-dolly（笔记本推轨 + 拉焦 + 倒影）/ saas3d-liquid-glass（透射玻璃）/ saas3d-launch-x（主屏更新 + 滚动截图）
 * 现成的手机界面截图：kb-mg://lib/mg/assets/saas/phone-*.jpg（浮层位置见 phone-layers.json）；真素材缩略图：assets/saas/media/b01–b24.jpg
 */
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

const W0 = () => (window.MG && MG.config.width) || 1920
const H0 = () => (window.MG && MG.config.height) || 1080
const warn = (msg) => (window.MG && MG.warn ? MG.warn(msg) : console.warn(msg))
const v3 = (a) => (a && a.isVector3 ? a.clone() : new THREE.Vector3(a ? a[0] || 0 : 0, a ? a[1] || 0 : 0, a ? a[2] || 0 : 0))

// ── 形状 ───────────────────────────────────────────────────────────

/** 圆角矩形（中心在原点），r 可以是 [左上, 右上, 右下, 左下] */
function roundedShape(w, h, r) {
  const rr = Array.isArray(r) ? r : [r, r, r, r]
  const [tl, tr, br, bl] = rr.map((x) => Math.min(x, w / 2, h / 2))
  const x0 = -w / 2
  const y0 = -h / 2
  const s = new THREE.Shape()
  s.moveTo(x0 + bl, y0)
  s.lineTo(x0 + w - br, y0)
  s.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + br)
  s.lineTo(x0 + w, y0 + h - tr)
  s.quadraticCurveTo(x0 + w, y0 + h, x0 + w - tr, y0 + h)
  s.lineTo(x0 + tl, y0 + h)
  s.quadraticCurveTo(x0, y0 + h, x0, y0 + h - tl)
  s.lineTo(x0, y0 + bl)
  s.quadraticCurveTo(x0, y0, x0 + bl, y0)
  return s
}
/** 平面圆角片（UV 铺满外接矩形，贴图不变形） */
function roundedPlane(w, h, r, seg = 24) {
  const g = new THREE.ShapeGeometry(roundedShape(w, h, r), seg)
  const pos = g.attributes.position
  const uv = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = pos.getX(i) / w + 0.5
    uv[i * 2 + 1] = pos.getY(i) / h + 0.5
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return g
}
/** 挤出的圆角板：group 0 = 正反面，group 1 = 侧边 + 倒角 */
function slab(w, h, r, depth, bevel, seg = 28) {
  const g = new THREE.ExtrudeGeometry(roundedShape(w - bevel * 2, h - bevel * 2, Math.max(0.0005, r - bevel)), {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 8,
    curveSegments: seg
  })
  g.translate(0, 0, -depth / 2)
  g.computeVertexNormals()
  return g
}

// ── 材质 ───────────────────────────────────────────────────────────

const FINISH = {
  titanium: { color: '#3b3d42', roughness: 0.32, metalness: 1 },
  natural: { color: '#b9b4a9', roughness: 0.3, metalness: 1 },
  white: { color: '#e6e4df', roughness: 0.28, metalness: 1 },
  black: { color: '#1d1e21', roughness: 0.26, metalness: 1 },
  space: { color: '#2c2d31', roughness: 0.42, metalness: 1 },
  silver: { color: '#c9cbcf', roughness: 0.36, metalness: 1 },
  // 抛光不锈钢（暗场微距里边框那道亮边）
  steel: { color: '#a7abb2', roughness: 0.14, metalness: 1 }
}
function metal(name, extra = {}) {
  const f = FINISH[name] || (typeof name === 'string' && name.startsWith('#') ? { color: name, roughness: 0.3, metalness: 1 } : FINISH.titanium)
  return new THREE.MeshPhysicalMaterial({ color: new THREE.Color(f.color), roughness: f.roughness, metalness: f.metalness, envMapIntensity: 1.15, clearcoat: 0.25, clearcoatRoughness: 0.2, ...extra })
}
const glassBlack = () => new THREE.MeshPhysicalMaterial({ color: '#030304', roughness: 0.06, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 0.45 })
/** 屏幕表面那层玻璃：只加反射（叠加混合），不挡下面的画面 */
const screenGlass = () =>
  new THREE.MeshPhysicalMaterial({ color: '#000000', roughness: 0.04, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 0.16, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })

// ── 贴图 ───────────────────────────────────────────────────────────

const texCache = new Map()
function loadTexture(url) {
  if (!url) return Promise.resolve(null)
  if (texCache.has(url)) return texCache.get(url)
  const p = new Promise((resolve) => {
    new THREE.TextureLoader().load(
      url,
      (t) => {
        t.colorSpace = THREE.SRGBColorSpace
        t.anisotropy = 16
        t.generateMipmaps = true
        t.minFilter = THREE.LinearMipmapLinearFilter
        resolve(t)
      },
      undefined,
      () => {
        warn(`saas3d：截图没加载出来：${url}`)
        resolve(null)
      }
    )
  })
  texCache.set(url, p)
  return p
}

/**
 * 屏幕材质：截图 + crop / scroll（shader 里做，滚动不用重画贴图）+ 亮度；没图时是深灰。
 * screen 对象上的 scroll / brightness / fade 可以直接 tl.to(…) 动画。
 */
function screenMaterial(tex, aspect) {
  const u = {
    map: { value: tex },
    has: { value: tex ? 1 : 0 },
    crop: { value: new THREE.Vector4(0, 0, 1, 1) },
    scroll: { value: 0 },
    viewH: { value: 1 },
    bright: { value: 1 },
    fade: { value: 1 },
    tint: { value: new THREE.Color('#0d0e12') },
    // 第二张图（换屏交叉淡化：screen.next(url) 预载，tl.to(screen, { mix: 1 })）
    map2: { value: null },
    has2: { value: 0 },
    mix2: { value: 0 },
    // 用透明通道（浮层 png）
    useAlpha: { value: 0 },
    opacity: { value: 1 },
    // 「挖空」：屏幕上某块（浮起来的那块 UI 原来的位置）压暗成底色；rect 是屏幕坐标 0..1（左上原点）
    // 最多 4 块（一块屏幕上可以有几个浮层）
    hole: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0)) },
    holeAmt: { value: [0, 0, 0, 0] },
    holeColor: { value: [0, 1, 2, 3].map(() => new THREE.Color('#0b0c0f')) },
    holeR: { value: [0.02, 0.02, 0.02, 0.02] },
    shadowAmt: { value: [0, 0, 0, 0] },
    shadowSoft: { value: [0.03, 0.03, 0.03, 0.03] },
    shadowOff: { value: [0, 1, 2, 3].map(() => new THREE.Vector2(0, 0)) },
    // 屏幕宽 / 高（圆角、投影按真实比例算，不被拉扁）
    aspect: { value: aspect || 1 }
  }
  const m = new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D map; uniform float has; uniform vec4 crop; uniform float scroll; uniform float viewH; uniform float bright; uniform float fade; uniform vec3 tint;
      uniform sampler2D map2; uniform float has2; uniform float mix2; uniform float useAlpha; uniform float opacity;
      uniform vec4 hole[4]; uniform float holeAmt[4]; uniform vec3 holeColor[4]; uniform float holeR[4];
      uniform float shadowAmt[4]; uniform float shadowSoft[4]; uniform vec2 shadowOff[4]; uniform float aspect;
      varying vec2 vUv;
      float rbox(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
      void main(){
        vec4 c = vec4(tint, 1.0);
        // 屏幕显示截图 crop 区域里宽度铺满、高度 viewH（占 crop 高度的比例）那一段，scroll 0..1 往下滚
        float y0 = (1.0 - viewH) * scroll;
        vec2 uv = vec2(crop.x + vUv.x * crop.z, 1.0 - (crop.y + (y0 + (1.0 - vUv.y) * viewH) * crop.w));
        if (has > 0.5) c = texture2D(map, uv);
        if (has2 > 0.5 && mix2 > 0.0) c = mix(c, texture2D(map2, uv), mix2);
        vec3 col = mix(tint, c.rgb, fade);
        vec2 p = vec2(vUv.x, 1.0 - vUv.y);
        // 浮层的软投影：只落在这块屏幕上（不会盖到机身边框），浮得越高越散、越往下偏
        for (int i = 0; i < 4; i++) {
          if (shadowAmt[i] > 0.0) {
            vec2 q = (p - (hole[i].xy + hole[i].zw * 0.5) - shadowOff[i]) * vec2(aspect, 1.0);
            float d = rbox(q, hole[i].zw * 0.5 * vec2(aspect, 1.0), holeR[i]);
            col *= 1.0 - shadowAmt[i] * (1.0 - smoothstep(-shadowSoft[i] * 0.4, shadowSoft[i], d));
          }
        }
        for (int i = 0; i < 4; i++) {
          if (holeAmt[i] > 0.0) {
            vec2 q = (p - (hole[i].xy + hole[i].zw * 0.5)) * vec2(aspect, 1.0);
            float d = rbox(q, hole[i].zw * 0.5 * vec2(aspect, 1.0), holeR[i]);
            col = mix(col, holeColor[i], holeAmt[i] * (1.0 - smoothstep(-0.003, 0.003, d)));
          }
        }
        float a = useAlpha > 0.5 ? c.a : 1.0;
        gl_FragColor = vec4(col * bright, a * opacity);
        #include <colorspace_fragment>
      }`
  })
  // 贴图是 sRGB 的：采样时 three 自动转线性；输出给后期链的是线性 HDR（colorspace_fragment 在渲染到 RT 时不转换）
  m.toneMapped = false
  m.userData.aspect = aspect
  return m
}

/** 屏幕控制对象（动画用）：scroll / brightness / fade / crop */
function screenHandle(mat, setTex) {
  const u = mat.uniforms
  return {
    material: mat,
    get scroll() {
      return u.scroll.value
    },
    set scroll(v) {
      u.scroll.value = v
    },
    get brightness() {
      return u.bright.value
    },
    set brightness(v) {
      u.bright.value = v
    },
    get fade() {
      return u.fade.value
    },
    set fade(v) {
      u.fade.value = v
    },
    get mix() {
      return u.mix2.value
    },
    set mix(v) {
      u.mix2.value = v
    },
    get opacity() {
      return u.opacity.value
    },
    set opacity(v) {
      u.opacity.value = v
    },
    /** 第 0 块挖空的浓度（tl.to(screen, { holeAmt: 1 })）；别的块用 setHole(i, v) */
    get holeAmt() {
      return u.holeAmt.value[0]
    },
    set holeAmt(v) {
      u.holeAmt.value[0] = v
    },
    setHole(i, v) {
      u.holeAmt.value[i] = v
    },
    _slots: 0,
    /** 领一个挖空 / 投影槽（0..3） */
    slot() {
      const i = this._slots
      if (i > 3) warn('saas3d：一块屏幕上最多 4 个浮层，多出来的没有挖空 / 投影')
      this._slots = Math.min(4, i + 1)
      return Math.min(3, i)
    },
    /** 投影（落在挖空区域周围）：amt 浓度 0..1、soft 散开（屏幕高的比例）、offY 往下偏；i = 第几块 */
    shadow(amt, soft, offY, i = 0) {
      u.shadowAmt.value[i] = amt
      if (soft !== undefined) u.shadowSoft.value[i] = soft
      if (offY !== undefined) u.shadowOff.value[i].set(0, offY)
    },
    /** 挖空区域（屏幕坐标 0..1，左上原点）+ 底色；i = 第几块 */
    hole(rect, color, radius, i = 0) {
      u.hole.value[i].set(rect[0], rect[1], rect[2], rect[3])
      if (color) u.holeColor.value[i].set(color)
      if (radius !== undefined) u.holeR.value[i] = radius
    },
    crop(c) {
      if (c) u.crop.value.set(c[0], c[1], c[2], c[3])
    },
    /** 截图坐标（0..1，左上原点）→ 屏幕坐标（屏幕可能裁掉了截图两边 / 下面一段），给 S.layer 的 rect 用 */
    fromImage(r) {
      const c = u.crop.value
      const vh = u.viewH.value
      return [(r[0] - c.x) / c.z, (r[1] - c.y) / (vh * c.w), r[2] / c.z, r[3] / (vh * c.w)]
    },
    /** 屏幕坐标 → 截图坐标 */
    toImage(r) {
      const c = u.crop.value
      const vh = u.viewH.value
      return [c.x + r[0] * c.z, c.y + r[1] * vh * c.w, r[2] * c.z, r[3] * vh * c.w]
    },
    view(h) {
      u.viewH.value = h
    },
    /** 预载第二张图，之后 tl.to(screen, { mix: 1 }) 交叉淡化过去 */
    async next(url) {
      const t2 = await loadTexture(url)
      u.map2.value = t2
      u.has2.value = t2 ? 1 : 0
    },
    setScreen: setTex
  }
}

// ── 环境（黑屋子 + 灯箱条） ─────────────────────────────────────────

function studioEnvironment(renderer, look) {
  const env = new THREE.Scene()
  env.background = new THREE.Color(look === 'light' ? '#8c8f96' : '#000000')
  const strip = (w, h, x, y, z, ry, rx, k) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k), side: THREE.DoubleSide }))
    m.position.set(x, y, z)
    m.rotation.set(rx || 0, ry || 0, 0)
    env.add(m)
  }
  if (look === 'light') {
    strip(14, 6, 0, 6, 0, 0, Math.PI / 2, 3.2)
    strip(4, 10, -7, 1, 2, Math.PI / 2, 0, 2.4)
    strip(4, 10, 7, 1, -2, -Math.PI / 2, 0, 2)
    strip(10, 6, 0, 1, 8, Math.PI, 0, 1.6)
  } else {
    // 两侧竖长条（勾边框的细长高光）+ 顶上一条横灯 + 后面一块很弱的面光
    strip(0.7, 9, -5.5, 1.5, 1.5, Math.PI / 2, 0, 6.5)
    strip(0.5, 9, 5.5, 1.2, -1, -Math.PI / 2, 0, 6)
    strip(8, 0.6, 0, 5.5, 1, 0, Math.PI / 2, 5)
    strip(6, 3, 0, 1, -7, 0, 0, 0.35)
    strip(1.2, 6, 2.5, 1, 6, Math.PI, 0, 0.25)
  }
  const pm = new THREE.PMREMGenerator(renderer)
  const tex = pm.fromScene(env, 0.02).texture
  pm.dispose()
  return tex
}

// ── 后期着色器 ─────────────────────────────────────────────────────

const ACCUM = {
  uniforms: { tSrc: { value: null }, w: { value: 1 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: `uniform sampler2D tSrc; uniform float w; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(tSrc, vUv).rgb * w, w); }`
}

/** 单趟散景景深（Dennis Gustafsson 的金角螺旋采样）：CoC 按物距算，前景压在清楚区域上也能糊开 */
const DOF = {
  uniforms: {
    tColor: { value: null },
    tDepth: { value: null },
    res: { value: new THREE.Vector2(1920, 1080) },
    near: { value: 0.05 },
    far: { value: 100 },
    focus: { value: 1 },
    aperture: { value: 1 },
    maxBlur: { value: 20 }
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tColor; uniform sampler2D tDepth; uniform vec2 res; uniform float near; uniform float far; uniform float focus; uniform float aperture; uniform float maxBlur;
    varying vec2 vUv;
    const float GOLDEN = 2.39996323;
    const int N = 110;
    float lin(float d){ float z = d * 2.0 - 1.0; return (2.0 * near * far) / (far + near - z * (far - near)); }
    float coc(float z){ return clamp(abs(1.0 / focus - 1.0 / z) * aperture * res.y * 0.018, 0.0, maxBlur); }
    void main(){
      float zc = lin(textureLod(tDepth, vUv, 0.0).r);
      float sc = coc(zc);
      vec3 col = min(textureLod(tColor, vUv, 0.0).rgb, vec3(2.5));
      float tot = 1.0;
      vec2 px = 1.0 / res;
      float radius = 0.5;
      float ang = 0.0;
      for (int i = 0; i < N; i++) {
        if (radius >= maxBlur) break;
        vec2 tc = vUv + vec2(cos(ang), sin(ang)) * px * radius;
        vec3 sCol = min(textureLod(tColor, tc, 0.0).rgb, vec3(2.5));
        float zs = lin(textureLod(tDepth, tc, 0.0).r);
        float ss = coc(zs);
        // 身后（更远）的点不许把模糊带到清楚的前景上
        if (zs > zc) ss = clamp(ss, 0.0, sc * 2.0);
        float m = smoothstep(radius - 0.5, radius + 0.5, ss);
        col += mix(col / tot, sCol, m);
        tot += 1.0;
        radius += 0.5 * maxBlur / (radius * 6.0 + 1.0) + 0.012 * maxBlur;
        ang += GOLDEN;
      }
      gl_FragColor = vec4(col / tot, 1.0);
    }`
}

/** 收尾：暗角 + 颗粒 + 边缘一点色差（还是线性颜色，色调映射在 OutputPass） */
const FINISH_FX = {
  uniforms: { tColor: { value: null }, res: { value: new THREE.Vector2(1920, 1080) }, vignette: { value: 0.55 }, grain: { value: 0.35 }, seed: { value: 0 }, ca: { value: 0.6 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tColor; uniform vec2 res; uniform float vignette; uniform float grain; uniform float seed; uniform float ca;
    varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + seed) * 43758.5453); }
    void main(){
      vec2 d = vUv - 0.5;
      float r2 = dot(d, d);
      vec2 off = d * r2 * ca * 0.012;
      vec3 c = vec3(texture2D(tColor, vUv + off).r, texture2D(tColor, vUv).g, texture2D(tColor, vUv - off).b);
      c *= mix(1.0, smoothstep(0.95, 0.15, r2 * 2.2), vignette);
      float n = (h(vUv * res) + h(vUv * res + 17.0) - 1.0) * grain * 0.045;
      c += n * (0.35 + 0.65 * clamp(dot(c, vec3(0.33)), 0.0, 1.0));
      gl_FragColor = vec4(max(c, 0.0), 1.0);
    }`
}

// ── 变速 ───────────────────────────────────────────────────────────

/** 模板原始时长 base 和场景时长的比（差不到 3% 当 1；夹在 0.5–2） */
export function stretchRate(base) {
  const D = (window.MG && MG.config.duration) || 0
  if (!base || !D) return 1
  const r = base / D
  if (Math.abs(r - 1) < 0.03) return 1
  return Math.min(2, Math.max(0.5, r))
}
let sfxPatched = 0
/** 之后的 MG.sfx 按模板时间写 at / dur，这里换成场景时间 */
function stretchSfx(rate) {
  if (!window.MG || sfxPatched) return
  sfxPatched = rate
  const raw = MG.sfx.bind(MG)
  MG.sfx = (id, opt = {}) => raw(id, { ...opt, at: (opt.at || 0) / rate, ...(opt.dur ? { dur: opt.dur / rate } : {}) })
}
/**
 * 不用 createStudio 的模板（纯 DOM + GSAP）也能整体变速：建好时间线后调 stretch(tl, 原始时长) 代替 MG.add(tl)，返回比例。
 * 之后再调的 MG.sfx 自动换算；之前已经调过的要自己先攒着、stretch 之后再发。
 */
export function stretch(tl, base) {
  const rate = stretchRate(base)
  if (!window.MG) return rate
  if (rate === 1) MG.add(tl)
  else {
    stretchSfx(rate)
    MG.add((T) => tl.totalTime(Math.max(0, T * rate), false))
  }
  return rate
}

// ── 主体 ───────────────────────────────────────────────────────────

export async function createStudio(target, opts = {}) {
  const o = Object.assign({ look: 'dark', glow: 0.6, grain: 0.35, vignette: 0.55, blur: 6, shutter: 0.5, exposure: 1, dof: {} }, opts)
  // 整体变速：base = 模板原始时长；场景时长（MG.config.duration）不一样时整条时间线、音效、每帧回调一起按比例快放 / 慢放（0.5–2 倍）
  const rate = stretchRate(o.base)
  if (rate !== 1) stretchSfx(rate)
  const W = Math.round(o.width || W0())
  const H = Math.round(o.height || H0())
  let canvas = typeof target === 'string' ? document.querySelector(target) : target
  if (!canvas) throw new Error('saas3d：找不到 ' + target)
  if (!(canvas instanceof HTMLCanvasElement)) {
    const host = canvas
    canvas = document.createElement('canvas')
    host.appendChild(canvas)
  }
  if (!canvas.style.position) Object.assign(canvas.style, { position: 'absolute', left: '0', top: '0' })
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' })
  renderer.setPixelRatio(1)
  renderer.setSize(W, H, false)
  canvas.style.width = `${W}px`
  canvas.style.height = `${H}px`
  renderer.toneMapping = THREE.AgXToneMapping !== undefined && o.tone === 'agx' ? THREE.AgXToneMapping : THREE.NeutralToneMapping
  renderer.toneMappingExposure = o.exposure
  renderer.autoClear = false

  const bgColor = new THREE.Color(o.background || (o.look === 'light' ? '#eceef2' : '#000000'))
  const scene = new THREE.Scene()
  scene.background = bgColor
  scene.environment = studioEnvironment(renderer, o.look === 'light' ? 'light' : 'dark')
  scene.environmentIntensity = o.look === 'void' ? 0.6 : 1
  // 一点直射光：让屏幕以外的面有体积（主光左上前、轮廓光右后）
  const key = new THREE.DirectionalLight(0xffffff, o.look === 'light' ? 1.6 : 0.7)
  key.position.set(-2, 3, 3)
  const rim = new THREE.DirectionalLight(0xcfe0ff, o.look === 'light' ? 0.6 : 1.4)
  rim.position.set(3, 2, -3)
  scene.add(key, rim)

  const camera = new THREE.PerspectiveCamera(24, W / H, 0.02, 60)
  const rig = { px: 0, py: 0.3, pz: 3, tx: 0, ty: 0, tz: 0, fov: 24, roll: 0, focus: 0, aperture: o.dof === false ? 0 : o.dof.aperture !== undefined ? o.dof.aperture : 1, shake: 0 }
  const focusAnchor = { obj: null }

  // 渲染目标
  const HF = THREE.HalfFloatType
  const rtMS = new THREE.WebGLRenderTarget(W, H, { type: HF, samples: 4, depthBuffer: true })
  const rtAcc = new THREE.WebGLRenderTarget(W, H, { type: HF, depthBuffer: false })
  const rtDepth = new THREE.WebGLRenderTarget(W, H, { type: THREE.UnsignedByteType, depthBuffer: true })
  rtDepth.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType)
  const rtDof = new THREE.WebGLRenderTarget(W, H, { type: HF, depthBuffer: false })
  const rtFin = new THREE.WebGLRenderTarget(W, H, { type: HF, depthBuffer: false })
  // 累加：dst += src（three 的 AdditiveBlending 是 src×srcAlpha + dst，会把权重乘两遍，所以自定义 ONE / ONE）
  const accQuad = new FullScreenQuad(
    new THREE.ShaderMaterial({
      ...ACCUM,
      uniforms: THREE.UniformsUtils.clone(ACCUM.uniforms),
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneFactor,
      depthTest: false,
      depthWrite: false,
      transparent: true
    })
  )
  const dofMat = new THREE.ShaderMaterial({ ...DOF, uniforms: THREE.UniformsUtils.clone(DOF.uniforms), depthTest: false, depthWrite: false })
  dofMat.uniforms.res.value.set(W, H)
  dofMat.uniforms.maxBlur.value = o.dof && o.dof.maxBlur ? o.dof.maxBlur : Math.round(H / 1080 * 30)
  const dofQuad = new FullScreenQuad(dofMat)
  const finMat = new THREE.ShaderMaterial({ ...FINISH_FX, uniforms: THREE.UniformsUtils.clone(FINISH_FX.uniforms), depthTest: false, depthWrite: false })
  finMat.uniforms.res.value.set(W, H)
  finMat.uniforms.vignette.value = o.vignette
  finMat.uniforms.grain.value = o.grain
  const finQuad = new FullScreenQuad(finMat)
  // 阈值 > 1：白底 UI（≈1.0）不糊成一片，只有高光、调亮的按钮、灯条才发光
  const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), o.glow, 0.55, o.bloomThreshold || (o.look === 'light' ? 1.6 : 1.1))
  const output = new OutputPass()
  output.renderToScreen = true
  const depthMat = new THREE.MeshBasicMaterial({ colorWrite: false })

  let tl = null
  const live = []
  const devices = []

  function updateCamera(t) {
    const sh = rig.shake
    const jx = sh ? (Math.sin(t * 1.7) * 0.6 + Math.sin(t * 3.1 + 1) * 0.4) * 0.004 * sh : 0
    const jy = sh ? (Math.sin(t * 1.3 + 2) * 0.6 + Math.sin(t * 2.7) * 0.4) * 0.003 * sh : 0
    camera.position.set(rig.px + jx, rig.py + jy, rig.pz)
    camera.up.set(Math.sin(rig.roll), Math.cos(rig.roll), 0)
    camera.lookAt(rig.tx, rig.ty, rig.tz)
    if (camera.fov !== rig.fov) {
      camera.fov = rig.fov
      camera.updateProjectionMatrix()
    }
    camera.updateMatrixWorld()
  }
  const tmp = new THREE.Vector3()
  let curT = 0
  function distTo(obj) {
    if (obj) {
      obj.getWorldPosition(tmp)
      return Math.max(0.05, tmp.distanceTo(camera.position))
    }
    if (rig.focus > 0) return rig.focus
    return Math.max(0.05, Math.hypot(rig.px - rig.tx, rig.py - rig.ty, rig.pz - rig.tz))
  }
  /** 对焦距离：最近一次 focusOn 的点；带 duration 的切换在这段时间里从上一个点平滑拉过去（拉焦） */
  function focusDistance() {
    let k = -1
    for (let i = 0; i < focusSwitches.length; i++) if (focusSwitches[i].at <= curT + 1e-6) k = i
    if (k < 0) return distTo(null)
    const s = focusSwitches[k]
    const d = distTo(s.obj)
    if (s.dur > 0 && curT < s.at + s.dur && k > 0 && !s.cut) {
      const x = (curT - s.at) / s.dur
      const e = x * x * (3 - 2 * x)
      // 按屈光度（1/距离）插值，和真镜头拉焦的观感一致
      const d0 = distTo(focusSwitches[k - 1].obj)
      return 1 / (1 / d0 + (1 / d - 1 / d0) * e)
    }
    return d
  }
  /** 同一时刻的场景状态：GSAP 时间线 + 每帧回调 */
  function setTime(t) {
    curT = t
    if (tl) tl.totalTime(Math.max(0, t), true)
    for (const f of live) f(t)
    updateCamera(t)
    scene.updateMatrixWorld()
  }
  /** 这一帧快门里画面动得多不多（机位 / 设备位置的变化），决定要不要取子帧 */
  function moving(t, dt) {
    setTime(t - dt)
    const a = [camera.position.clone(), new THREE.Vector3(rig.tx, rig.ty, rig.tz), ...devices.map((d) => d.group.getWorldPosition(new THREE.Vector3()))]
    const ra = devices.map((d) => d.group.rotation.clone())
    setTime(t)
    const b = [camera.position.clone(), new THREE.Vector3(rig.tx, rig.ty, rig.tz), ...devices.map((d) => d.group.getWorldPosition(new THREE.Vector3()))]
    let m = 0
    a.forEach((p, i) => (m = Math.max(m, p.distanceTo(b[i]))))
    devices.forEach((d, i) => (m = Math.max(m, Math.abs(d.group.rotation.x - ra[i].x) + Math.abs(d.group.rotation.y - ra[i].y) + Math.abs(d.group.rotation.z - ra[i].z))))
    return m
  }

  function render(T) {
    // 场景时间 → 模板自己的时间（变速）
    const t = T * rate
    const fps = (window.MG && MG.config.fps) || 30
    const dt = (o.shutter / fps) * rate
    let n = Math.max(1, Math.round(o.blur))
    const span = t - clampToShot(t - dt, t)
    if (n > 1 && (span < 1e-5 || moving(t, span) < 0.0015)) n = 1
    renderer.setRenderTarget(rtAcc)
    renderer.setClearColor(0x000000, 0)
    renderer.clear()
    for (let i = 0; i < n; i++) {
      setTime(n > 1 ? t - span * (i / (n - 1)) : t)
      renderer.setRenderTarget(rtMS)
      renderer.setClearColor(bgColor, 1)
      renderer.clear()
      renderer.render(scene, camera)
      accQuad.material.uniforms.tSrc.value = rtMS.texture
      accQuad.material.uniforms.w.value = 1 / n
      renderer.setRenderTarget(rtAcc)
      accQuad.render(renderer)
    }
    setTime(t)
    let src = rtAcc
    if (rig.aperture > 0.001) {
      scene.overrideMaterial = depthMat
      const bg = scene.background
      scene.background = null
      renderer.setRenderTarget(rtDepth)
      renderer.clear()
      renderer.render(scene, camera)
      scene.overrideMaterial = null
      scene.background = bg
      const u = dofMat.uniforms
      u.tColor.value = rtAcc.texture
      u.tDepth.value = rtDepth.depthTexture
      u.near.value = camera.near
      u.far.value = camera.far
      u.focus.value = focusDistance()
      u.aperture.value = rig.aperture
      renderer.setRenderTarget(rtDof)
      dofQuad.render(renderer)
      src = rtDof
    }
    if (bloom.strength > 0.001) bloom.render(renderer, null, src, 0, false)
    finMat.uniforms.tColor.value = src.texture
    finMat.uniforms.seed.value = (t * 37.17) % 100
    renderer.setRenderTarget(rtFin)
    finQuad.render(renderer)
    output.render(renderer, null, rtFin)
    for (const f of afterRender) f(t)
  }
  const afterRender = []

  // ── 设备 ──

  function place(group, a) {
    group.position.set(a.x || 0, a.y || 0, a.z || 0)
    group.rotation.set(a.rotX || 0, a.rotY || 0, a.rotZ || 0)
    if (a.scale) group.scale.setScalar(a.scale)
    scene.add(group)
  }
  function anchors(group, map) {
    const out = {}
    for (const [k, p] of Object.entries(map)) {
      const ob = new THREE.Object3D()
      ob.position.set(p[0], p[1], p[2])
      group.add(ob)
      out[k] = ob
    }
    return (name) => out[name] || out.center
  }
  async function screenFor(a, aspect) {
    const tex = await loadTexture(a.screen)
    const mat = screenMaterial(tex, aspect)
    const c = a.crop ? [...a.crop] : [0, 0, 1, 1]
    if (tex && tex.image) {
      const imgAspect = (c[2] * tex.image.width) / (c[3] * tex.image.height)
      if (a.fit !== 'stretch' && imgAspect > aspect * 1.05) {
        // 截图比屏幕「宽」：裁掉左右两边（居中）
        const k = aspect / imgAspect
        c[0] += (c[2] * (1 - k)) / 2
        c[2] *= k
      } else if (a.fit !== 'stretch') {
        // 截图比屏幕「瘦高」：按宽度铺满，只显示上面一段（scroll 往下滚）；差不到 5% 就直接拉满（手机截图别裁掉底部标签栏）
        const vh = Math.min(1, imgAspect / aspect)
        mat.uniforms.viewH.value = vh > 0.95 ? 1 : vh
      }
    }
    mat.uniforms.crop.value.set(c[0], c[1], c[2], c[3])
    if (a.brightness) mat.uniforms.bright.value = a.brightness
    const h = screenHandle(mat, async (url, crop) => {
      const t2 = await loadTexture(url)
      mat.uniforms.map.value = t2
      mat.uniforms.has.value = t2 ? 1 : 0
      if (crop) mat.uniforms.crop.value.set(crop[0], crop[1], crop[2], crop[3])
    })
    return h
  }

  /** iPhone（6.1 寸比例，单位：米，机身 0.0716 × 0.1476 × 0.0083；默认放大 10 倍方便取景） */
  async function phone(a = {}) {
    const k = 10
    const w = 0.0716 * k
    const h = 0.1476 * k
    const d = 0.0083 * k
    const r = 0.0118 * k
    const group = new THREE.Group()
    const body = new THREE.Mesh(slab(w, h, r, d * 0.62, d * 0.19), [glassBlack(), metal(a.finish || 'titanium')])
    group.add(body)
    // 正面：黑边玻璃 + 屏幕 + 灵动岛 + 玻璃反射层
    const bez = 0.0019 * k
    const sw = w - bez * 2
    const sh = h - bez * 2
    const screen = await screenFor(a, sw / sh)
    const zf = d / 2 + 0.0002
    const scr = new THREE.Mesh(roundedPlane(sw, sh, r - bez * 0.9), screen.material)
    scr.position.z = zf
    group.add(scr)
    const island = new THREE.Mesh(roundedPlane(0.0254 * k, 0.0074 * k, 0.0037 * k), new THREE.MeshBasicMaterial({ color: '#000000' }))
    island.position.set(0, h / 2 - bez - 0.0068 * k, zf + 0.0001)
    group.add(island)
    const gl = new THREE.Mesh(roundedPlane(w - bez * 0.6, h - bez * 0.6, r - bez * 0.3), screenGlass())
    gl.position.z = zf + 0.0003
    group.add(gl)
    // 侧键（左：静音 + 音量两颗，右：电源）
    const btn = metal(a.finish || 'titanium', { roughness: 0.22 })
    const key = (y, len, side) => {
      const m = new THREE.Mesh(new RoundedBoxGeometry(0.0012 * k, len, d * 0.42, 3, 0.0005 * k), btn)
      m.position.set(side * (w / 2 + 0.0004 * k), y, 0)
      group.add(m)
    }
    key(h * 0.29, 0.0075 * k, -1)
    key(h * 0.18, 0.011 * k, -1)
    key(h * 0.08, 0.011 * k, -1)
    key(h * 0.16, 0.017 * k, 1)
    place(group, a)
    const dev = { kind: 'phone', group, screen, size: [w, h, d], screenRect: { parent: group, cx: 0, cy: 0, w: sw, h: sh, z: zf, url: a.screen }, anchor: anchors(group, { center: [0, 0, zf], top: [0, h * 0.36, zf], bottom: [0, -h * 0.36, zf], island: [0, h / 2 - bez - 0.0068 * k, zf], edge: [w / 2, 0, 0], left: [-w * 0.32, 0, zf], right: [w * 0.32, 0, zf] }) }
    devices.push(dev)
    return dev
  }

  /** MacBook Pro 14 寸比例（0.3122 × 0.2212，屏 16:10.3），默认放大 4 倍 */
  async function laptop(a = {}) {
    const k = 4
    const bw = 0.3122 * k
    const bd = 0.2212 * k
    const bt = 0.0155 * k * 0.5
    const group = new THREE.Group()
    const alu = metal(a.finish || 'space', { clearcoat: 0, roughness: a.finish === 'silver' ? 0.4 : 0.48 })
    const base = new THREE.Mesh(new RoundedBoxGeometry(bw, bt, bd, 6, 0.006 * k), alu)
    base.position.set(0, bt / 2, 0)
    group.add(base)
    // 键盘槽 + 键（实例化），触控板
    const kbW = bw * 0.82
    const kbD = bd * 0.42
    const well = new THREE.Mesh(new THREE.PlaneGeometry(kbW, kbD), new THREE.MeshStandardMaterial({ color: '#050506', roughness: 0.9 }))
    well.rotation.x = -Math.PI / 2
    well.position.set(0, bt + 0.0003, -bd * 0.12)
    group.add(well)
    const cols = 14
    const rows = 6
    const ks = (kbW / cols) * 0.86
    const keyGeo = new RoundedBoxGeometry(ks, 0.0012 * k, ks * 0.92, 2, 0.0012 * k)
    const keyMat = new THREE.MeshPhysicalMaterial({ color: '#0b0b0d', roughness: 0.55, metalness: 0, clearcoat: 0.2, envMapIntensity: 0.6 })
    const keys = new THREE.InstancedMesh(keyGeo, keyMat, cols * rows)
    const mx = new THREE.Matrix4()
    let n = 0
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const x = -kbW / 2 + (kbW / cols) * (c + 0.5)
        const z = -bd * 0.12 - kbD / 2 + (kbD / rows) * (r + 0.5)
        mx.makeTranslation(x, bt + 0.0009 * k, z)
        keys.setMatrixAt(n++, mx)
      }
    group.add(keys)
    const pad = new THREE.Mesh(roundedPlane(bw * 0.4, bd * 0.3, 0.006 * k), new THREE.MeshPhysicalMaterial({ color: a.finish === 'silver' ? '#bfc1c6' : '#26272b', roughness: 0.3, metalness: 0.6, envMapIntensity: 0.8 }))
    pad.rotation.x = -Math.PI / 2
    pad.position.set(0, bt + 0.0003, bd * 0.3)
    group.add(pad)
    // 屏幕盖（铰链在后沿），open 0..1 → 0°..105°（默认 0.95 ≈ 100°）
    const lidH = bd * 1.0
    const lidT = 0.0062 * k
    const hinge = new THREE.Group()
    hinge.position.set(0, bt, -bd / 2)
    group.add(hinge)
    const lid = new THREE.Group()
    hinge.add(lid)
    const shell = new THREE.Mesh(new RoundedBoxGeometry(bw, lidH, lidT, 6, 0.005 * k), alu)
    shell.position.set(0, lidH / 2, -lidT / 2)
    lid.add(shell)
    const bezel = new THREE.Mesh(roundedPlane(bw - 0.002 * k, lidH - 0.002 * k, 0.009 * k), glassBlack())
    bezel.position.set(0, lidH / 2, 0.0002)
    lid.add(bezel)
    const sw = bw * 0.94
    const sh = lidH * 0.9
    const screen = await screenFor(a, sw / sh)
    const scr = new THREE.Mesh(roundedPlane(sw, sh, [0.008 * k, 0.008 * k, 0.002 * k, 0.002 * k]), screen.material)
    scr.position.set(0, lidH / 2 + lidH * 0.02, 0.0005)
    lid.add(scr)
    const gl = new THREE.Mesh(roundedPlane(bw - 0.002 * k, lidH - 0.002 * k, 0.009 * k), screenGlass())
    gl.position.set(0, lidH / 2, 0.0009)
    lid.add(gl)
    const ctl = {
      get open() {
        return ctl._o
      },
      set open(v) {
        ctl._o = v
        // 0 = 合上（屏幕朝下扣在键盘上，+90°），1 = 屏幕往后仰约 12°
        lid.rotation.x = Math.PI / 2 - v * (Math.PI / 2 + 0.21)
      },
      _o: 0
    }
    ctl.open = a.open !== undefined ? a.open : 1
    place(group, a)
    const sc = [0, lidH / 2 + lidH * 0.02, 0.0005]
    const dev = {
      kind: 'laptop',
      group,
      screen,
      screenRect: { parent: lid, cx: 0, cy: sc[1], w: sw, h: sh, z: sc[2], url: a.screen },
      lid: ctl,
      size: [bw, lidH, bd],
      anchor: (name) => {
        const pts = { center: sc, screen: sc, topLeft: [-sw * 0.3, lidH * 0.8, 0.001], right: [sw * 0.3, lidH * 0.5, 0.001], keyboard: [0, 0, -bd * 0.12], pad: [0, 0, bd * 0.3] }
        const p = pts[name] || pts.center
        const ob = new THREE.Object3D()
        ob.position.set(p[0], p[1], p[2])
        if (name === 'keyboard' || name === 'pad') group.add(ob)
        else lid.add(ob)
        return ob
      }
    }
    devices.push(dev)
    return dev
  }

  /** 悬浮的屏幕板：截图 + 圆角 + 厚度（玻璃侧边）+ 可选 mac 窗口栏 */
  async function panel(a = {}) {
    const tex = await loadTexture(a.screen)
    const ia = tex && tex.image ? ((a.crop ? a.crop[2] : 1) * tex.image.width) / ((a.crop ? a.crop[3] : 1) * tex.image.height) : 16 / 10
    const w = a.width || 1.6
    const h = a.height || w / ia
    const r = a.radius !== undefined ? a.radius : Math.min(w, h) * 0.035
    const t = a.thickness !== undefined ? a.thickness : 0.012
    const group = new THREE.Group()
    const edge = new THREE.MeshPhysicalMaterial({ color: a.edgeColor || '#16171b', roughness: 0.15, metalness: 0.2, clearcoat: 1, envMapIntensity: 1.3 })
    const back = new THREE.Mesh(slab(w, h, r, t * 0.6, t * 0.2, 20), [new THREE.MeshPhysicalMaterial({ color: '#08080a', roughness: 0.4 }), edge])
    group.add(back)
    const screen = await screenFor({ ...a }, w / h)

    const scr = new THREE.Mesh(roundedPlane(w - t * 0.15, h - t * 0.15, r * 0.96), screen.material)
    scr.position.z = t / 2 + 0.0004
    group.add(scr)
    if (a.glass !== false) {
      const gl = new THREE.Mesh(roundedPlane(w, h, r), screenGlass())
      gl.position.z = t / 2 + 0.0008
      gl.material.envMapIntensity = 0.35
      group.add(gl)
    }
    place(group, a)
    const zf = t / 2 + 0.0005
    const dev = { kind: 'panel', group, screen, size: [w, h, t], screenRect: { parent: group, cx: 0, cy: 0, w: w - t * 0.15, h: h - t * 0.15, z: t / 2 + 0.0004, url: a.screen }, anchor: anchors(group, { center: [0, 0, zf], top: [0, h * 0.35, zf], bottom: [0, -h * 0.35, zf], left: [-w * 0.35, 0, zf], right: [w * 0.35, 0, zf], topLeft: [-w * 0.35, h * 0.35, zf], topRight: [w * 0.35, h * 0.35, zf] }) }
    devices.push(dev)
    return dev
  }

  // ── 浮层：屏幕上的一块 UI 浮起来（标签栏、按钮、卡片） ──

  /**
   * dev 屏幕上的一块（rect = [x, y, w, h]，屏幕坐标 0..1、左上原点）做成独立的一层，可以浮起来。
   * screen：这一层的图（默认 = 设备当前截图，crop 自动对上 rect）；crop：图里取哪块；alpha：用 png 透明通道
   * radius：圆角（'pill' 胶囊 / 0..0.5 占短边比例，默认 0.18）；thickness：厚度（> 0 时是一块有侧边的玻璃板）
   * shadow：投影浓度 0..1（默认 0.75，只落在下面那块屏幕 / 浮层上，不盖机身）；hole：浮起时原位置压暗成这个颜色（字符串 = 颜色，false = 不挖）
   * on：叠在另一个浮层上（「+」号浮在标签栏上）——投影 / 挖空落在那一层上；rect 还是按设备屏幕算
   * 返回 { group, screen, lift（浮起高度，可动画）, visible, size }
   */
  async function layer(dev, a = {}) {
    const R = dev.screenRect
    if (!R) throw new Error('saas3d.layer：这个设备没有屏幕')
    // rect：屏幕坐标；imageRect：截图坐标（自动换算，屏幕裁了截图两边也对得上）
    const rect = a.rect || (a.imageRect ? dev.screen.fromImage(a.imageRect) : [0, 0, 1, 1])
    const w = rect[2] * R.w
    const h = rect[3] * R.h
    const rad = a.radius === 'pill' ? Math.min(w, h) / 2 : Math.min(w, h) * (a.radius !== undefined ? a.radius : 0.18)
    const url = a.screen || R.url
    const tex = await loadTexture(url)
    const mat = screenMaterial(tex, w / h)
    const crop = a.crop || (a.screen ? null : dev.screen.toImage(rect))
    if (crop) mat.uniforms.crop.value.set(crop[0], crop[1], crop[2], crop[3])
    if (a.alpha || (typeof url === 'string' && /\.png($|\?)/i.test(url) && a.alpha !== false)) {
      mat.uniforms.useAlpha.value = 1
      mat.transparent = true
    }
    if (a.brightness) mat.uniforms.bright.value = a.brightness
    const handle = screenHandle(mat, async () => { })
    // 落投影 / 挖空的那一层：默认设备屏幕；on = 另一个浮层（rect 换算到那一层自己的 0..1 坐标）
    const host = a.on ? a.on : null
    const hostScreen = host ? host.screen : dev.screen
    const hr = host ? host.rect : [0, 0, 1, 1]
    const local = [(rect[0] - hr[0]) / hr[2], (rect[1] - hr[1]) / hr[3], rect[2] / hr[2], rect[3] / hr[3]]
    const hostH = host ? host.size[1] : R.h
    const baseZ = host ? () => host.topZ() : () => R.z + 0.0008
    const pivot = new THREE.Group()
    const cx = R.cx - R.w / 2 + (rect[0] + rect[2] / 2) * R.w
    const cy = R.cy + R.h / 2 - (rect[1] + rect[3] / 2) * R.h
    pivot.position.set(cx, cy, baseZ())
    R.parent.add(pivot)
    const th = a.thickness || 0
    if (th > 0) {
      const edge = new THREE.MeshPhysicalMaterial({ color: a.edgeColor || '#2a2c33', roughness: 0.08, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 0.7 })
      const body = new THREE.Mesh(slab(w, h, rad, th * 0.6, th * 0.2, 24), [new THREE.MeshBasicMaterial({ color: '#000' }), edge])
      body.position.z = th / 2
      pivot.add(body)
    }
    const face = new THREE.Mesh(roundedPlane(w, h, rad), mat)
    face.position.z = th + 0.0002
    pivot.add(face)
    if (a.glass !== false && th > 0) {
      const gl = new THREE.Mesh(roundedPlane(w, h, rad), screenGlass())
      gl.position.z = th + 0.0005
      pivot.add(gl)
    }
    const shStrength = a.shadow !== undefined ? a.shadow : 0.75
    const holeOn = a.hole !== false
    // 圆角半径换算成「宿主屏幕高」的单位（shader 里按真实比例算）
    const si = hostScreen.slot()
    hostScreen.hole(local, typeof a.hole === 'string' ? a.hole : undefined, rad / hostH, si)
    const lay = {
      group: pivot,
      screen: handle,
      size: [w, h],
      rect,
      _lift: 0,
      topZ: () => pivot.position.z + th + 0.0004,
      get visible() {
        return pivot.visible
      },
      set visible(v) {
        pivot.visible = v
        if (!v) {
          hostScreen.shadow(0, undefined, undefined, si)
          if (holeOn) hostScreen.setHole(si, 0)
        } else lay.lift = lay._lift
      },
      get lift() {
        return lay._lift
      },
      set lift(v) {
        lay._lift = v
        pivot.position.z = baseZ() + v
        if (!pivot.visible) return
        const m = Math.min(w, h)
        const k = Math.min(1, v / (m * 0.3 + 1e-6))
        // 浮得越高：影子越散、越淡、越往下偏（光从上面来）
        hostScreen.shadow(shStrength * k * (1 - Math.min(0.45, v / (m * 2.5))), (0.004 + v * 0.9) / hostH, (v * 0.45) / hostH, si)
        if (holeOn) hostScreen.setHole(si, Math.min(1, k * 1.6))
      }
    }
    lay.lift = a.lift || 0
    // 叠在别的浮层上：宿主动了跟着动
    if (host) live.push(() => (pivot.position.z = baseZ() + lay._lift))
    devices.push({ group: pivot })
    return lay
  }

  // ── 镜头 / 焦点 ──

  /** 剪切点：运动模糊的子帧不跨过这些时刻（不然上一个镜头会叠到下一个镜头的第一帧上） */
  const cuts = []
  function cut(at) {
    cuts.push(at)
    cuts.sort((x, y) => x - y)
  }
  function clampToShot(ti, t) {
    for (const c of cuts) if (ti < c && c <= t + 1e-6) ti = c
    return ti
  }
  /** 一个镜头：at 那一刻切到 from 机位，duration 内运动到 to（两头都写死，来回拖时间线也不会乱） */
  function shot(tlx, a) {
    const at = a.at || 0
    const vars = (c) => {
      const v = {}
      if (c.pos) Object.assign(v, { px: c.pos[0], py: c.pos[1], pz: c.pos[2] })
      if (c.target) Object.assign(v, { tx: c.target[0], ty: c.target[1], tz: c.target[2] })
      for (const k of ['fov', 'roll', 'focus', 'aperture', 'shake']) if (c[k] !== undefined) v[k] = c[k]
      return v
    }
    const from = vars(a.from || {})
    const to = vars(a.to || a.from || {})
    tlx.fromTo(rig, from, { ...to, duration: a.duration || 2, ease: a.ease || 'sine.inOut', immediateRender: at === 0 }, at)
    if (at > 0) cut(at)
    return at + (a.duration || 2)
  }

  function camera_(c) {
    if (c.pos) [rig.px, rig.py, rig.pz] = c.pos
    if (c.target) [rig.tx, rig.ty, rig.tz] = c.target
    for (const k of ['fov', 'roll', 'focus', 'aperture', 'shake']) if (c[k] !== undefined) rig[k] = c[k]
    updateCamera(0)
  }
  function cameraTo(tlx, c, a = {}) {
    const vars = {}
    if (c.pos) Object.assign(vars, { px: c.pos[0], py: c.pos[1], pz: c.pos[2] })
    if (c.target) Object.assign(vars, { tx: c.target[0], ty: c.target[1], tz: c.target[2] })
    for (const k of ['fov', 'roll', 'focus', 'aperture', 'shake']) if (c[k] !== undefined) vars[k] = c[k]
    tlx.to(rig, { ...vars, duration: a.duration || 2, ease: a.ease || 'power2.inOut' }, a.at || 0)
    return (a.at || 0) + (a.duration || 2)
  }
  /** 焦点跟着一个 3D 点（设备的 anchor 或 [x,y,z]）；at 之前不变；null = 回到「机位到目标点的距离」 */
  function focusOn(tlx, anchor, a = {}) {
    let obj = null
    if (anchor) {
      if (anchor.isObject3D) obj = anchor
      else {
        obj = new THREE.Object3D()
        obj.position.copy(v3(anchor))
        scene.add(obj)
      }
    }
    // 不进 GSAP：每帧按时间查（来回拖时间线也对）；duration > 0 = 从上一个焦点平滑拉过来（拉焦），落在剪切点上的不拉
    const at = tlx ? a.at || 0 : -1
    focusSwitches.push({ at, obj, dur: a.duration || 0, cut: cuts.some((c) => Math.abs(c - at) < 1e-4) })
    focusSwitches.sort((x, y) => x.at - y.at)
  }
  const focusSwitches = []

  /**
   * 地面倒影（黑镜面台）：把设备沿地面镜像一份（每帧同步姿态，材质共用 → 屏幕内容一样），上面盖一层底色，离设备越远越不透明。
   * { y 地面高度（默认 0）, reflect 倒影强度 0..1（默认 0.22）, radius 倒影可见半径（默认 1.6）, of 只镜像这些设备（默认全部） }
   */
  function floor(a = {}) {
    const y = a.y || 0
    const list = (a.of || devices.filter((d) => d.kind)).map((d) => d.group || d)
    for (const g of list) {
      const m = g.clone(true)
      const src = []
      const dst = []
      g.traverse((o) => src.push(o))
      m.traverse((o) => dst.push(o))
      scene.add(m)
      live.push(() => {
        for (let i = 1; i < src.length; i++) {
          dst[i].position.copy(src[i].position)
          dst[i].quaternion.copy(src[i].quaternion)
          dst[i].scale.copy(src[i].scale)
          dst[i].visible = src[i].visible
        }
        m.visible = g.visible
        m.position.set(g.position.x, 2 * y - g.position.y, g.position.z)
        m.rotation.set(-g.rotation.x, g.rotation.y, -g.rotation.z)
        m.scale.set(g.scale.x, -g.scale.y, g.scale.z)
      })
    }
    const fm = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: { color: { value: bgColor.clone() }, refl: { value: a.reflect !== undefined ? a.reflect : 0.22 }, radius: { value: a.radius || 1.6 }, center: { value: new THREE.Vector2(a.center ? a.center[0] : 0, a.center ? a.center[1] : 0) } },
      vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform vec3 color; uniform float refl; uniform float radius; uniform vec2 center; varying vec3 vW;
        void main(){ float d = length(vW.xz - center); float a = 1.0 - refl * (1.0 - smoothstep(radius * 0.25, radius, d)); gl_FragColor = vec4(color, a); }`
    })
    fm.toneMapped = false
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), fm)
    plane.rotation.x = -Math.PI / 2
    plane.position.y = y
    plane.renderOrder = 5
    scene.add(plane)
    return { mesh: plane, material: fm }
  }

  function toScreen(p) {
    const wp = p && p.isObject3D ? p.getWorldPosition(new THREE.Vector3()) : v3(p)
    wp.project(camera)
    return [(wp.x * 0.5 + 0.5) * W, (-wp.y * 0.5 + 0.5) * H, wp.z]
  }

  const api = {
    THREE,
    scene,
    cam3: camera,
    renderer,
    rig,
    W,
    H,
    phone,
    laptop,
    panel,
    layer,
    shot,
    cut,
    floor,
    /** 自己加进 scene 的物体也参与「这一帧动得多不多」的判断（不然镜头不动、只有它动时不出运动模糊） */
    track(obj) {
      devices.push({ group: obj })
      return obj
    },
    /** 底色（可以每帧改：换场景时背景色跟着变） */
    background(c) {
      bgColor.set(c)
    },
    /** at 那一刻显示 / 隐藏一个设备（多镜头时换场景用） */
    show(tlx, dev, at, visible = true) {
      const g = dev.group || dev
      tlx.set(g, { visible }, at)
    },
    camera: camera_,
    cameraTo,
    focusOn,
    apertureTo(tlx, v, a = {}) {
      tlx.to(rig, { aperture: v, duration: a.duration || 1, ease: a.ease || 'power2.inOut' }, a.at || 0)
    },
    light: { key, rim },
    /** 场景的时间线（已 MG.add；运动模糊按它取子帧）——所有三维动画都加在它上面 */
    timeline() {
      if (!tl) {
        tl = gsap.timeline({ paused: true })
        if (window.MG) MG.add(rate === 1 ? tl : (T) => tl.totalTime(Math.max(0, T * rate), true))
      }
      return tl
    },
    /** 每帧回调（t 秒，子帧时也会调）：程序化的漂浮、屏幕内容变化 */
    onFrame(fn) {
      live.push(fn)
    },
    /** 主帧画完之后（DOM 跟着 3D 点走的标注在这里摆位置） */
    afterRender(fn) {
      afterRender.push(fn)
    },
    toScreen,
    glow(v) {
      bloom.strength = v
    },
    render
  }
  if (window.MG) MG.onRender((t) => render(t))
  window.MGKit = window.MGKit || {}
  window.MGKit.saas3d = { createStudio }
  return api
}

/**
 * 逐词浮现的大字（DOM）：el 里的文字按词拆成 span（中文逐字、英文按词），每个从模糊 + 下沉 + 透明到清楚。
 * 返回结束时间。opts：at、stagger（默认 0.06）、dur（默认 0.9）、blur（默认 14px）、y（默认 0.25em）
 */
export function wordsIn(tl, el, opts = {}) {
  const node = typeof el === 'string' ? document.querySelector(el) : el
  if (!node) return opts.at || 0
  if (!node.dataset.split) {
    const text = node.textContent
    node.textContent = ''
    for (const tok of text.match(/[A-Za-z0-9][A-Za-z0-9.,'’%+\-]*\s*|\s+|[^\sA-Za-z0-9][，。！？、：；]?/gu) || []) {
      const s = document.createElement('span')
      s.textContent = tok
      s.style.display = 'inline-block'
      s.style.whiteSpace = 'pre'
      node.appendChild(s)
    }
    node.dataset.split = '1'
  }
  const spans = [...node.children]
  const at = opts.at || 0
  const st = opts.stagger !== undefined ? opts.stagger : 0.06
  const dur = opts.dur || 0.9
  tl.fromTo(spans, { opacity: 0, filter: `blur(${opts.blur || 14}px)`, y: opts.y || '0.25em' }, { opacity: 1, filter: 'blur(0px)', y: 0, duration: dur, ease: opts.ease || 'expo.out', stagger: st }, at)
  return at + dur + st * Math.max(0, spans.length - 1)
}

/** 逐词退场（往上、变糊、透明），返回结束时间 */
export function wordsOut(tl, el, opts = {}) {
  const node = typeof el === 'string' ? document.querySelector(el) : el
  if (!node) return opts.at || 0
  const spans = node.dataset.split ? [...node.children] : [node]
  const at = opts.at || 0
  const st = opts.stagger !== undefined ? opts.stagger : 0.03
  const dur = opts.dur || 0.5
  tl.to(spans, { opacity: 0, filter: `blur(${opts.blur || 10}px)`, y: opts.y || '-0.15em', duration: dur, ease: 'power2.in', stagger: st }, at)
  return at + dur + st * Math.max(0, spans.length - 1)
}

if (typeof window !== 'undefined') {
  window.MGKit = window.MGKit || {}
  window.MGKit.saas3d = { createStudio, wordsIn, wordsOut, stretch }
}
