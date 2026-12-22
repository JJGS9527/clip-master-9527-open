/**
 * intro3d-cuts.js —— 快切：一组画面越切越快，最后标题砸进来。
 *
 * 两类画法：
 * - 着色器转场（整屏一块平面 + 后期）：flash 闪白 / strobe 频闪 / punch 推镜冲击 / whip 甩镜 / glitch 故障 / burn 烧片 / zoom 无限推进 /
 *   split 分割滑入 / slices 斜条 / black 黑场卡点 / shake 手持抖动 / title 字卡穿插；
 * - 真三维：cube 立方体翻转 / page 书页卷起（逐顶点弯曲 + 受光）/ blinds 百叶竖条翻转 / slam 白边照片砸到桌上叠起来 /
 *   polaroid 拍立得弹到虚化背景上 / grid 2×2 → 3×3 一格格填满。
 * 每一刀的时刻在 plan.marks（越切越快 / 匀速 / 卡拍），最后一刀停在最后一个素材上，标题（屏幕层）砸进来。
 */
import * as THREE from 'three'
import * as K from './intro3d-kit.js'

const CutShader = {
  uniforms: {
    tA: { value: null },
    tB: { value: null },
    cA: { value: new THREE.Vector4(1, 1, 0, 0) },
    cB: { value: new THREE.Vector4(1, 1, 0, 0) },
    uK: { value: 0 },
    uMode: { value: 0 },
    uScale: { value: 1 },
    uScaleB: { value: 1 },
    uOff: { value: new THREE.Vector2(0, 0) },
    uRot: { value: 0 },
    uDir: { value: 1 },
    uAspect: { value: 1.78 },
    uInner: { value: 0.2 },
    uDim: { value: 1 }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tA, tB;
    uniform vec4 cA, cB;
    uniform float uK, uScale, uScaleB, uRot, uDir, uAspect, uInner, uDim;
    uniform int uMode;
    uniform vec2 uOff;
    varying vec2 vUv;
    vec3 sA(vec2 q) { return texture2D(tA, cA.zw + clamp(q, 0.0, 1.0) * cA.xy).rgb; }
    vec3 sB(vec2 q) { return texture2D(tB, cB.zw + clamp(q, 0.0, 1.0) * cB.xy).rgb; }
    bool inside(vec2 q) { return q.x >= 0.0 && q.x <= 1.0 && q.y >= 0.0 && q.y <= 1.0; }
    vec2 xf(vec2 uv, float s, float rot, vec2 off) {
      vec2 d = (uv - 0.5) * vec2(uAspect, 1.0);
      float c = cos(rot), si = sin(rot);
      d = vec2(c * d.x - si * d.y, si * d.x + c * d.y);
      return d / vec2(uAspect, 1.0) / s + 0.5 + off;
    }
    void main() {
      vec2 qa = xf(vUv, uScale, uRot, uOff);
      vec3 col = sA(qa);
      float k = uK;
      if (uMode == 1) {
        col = mix(col, sB(xf(vUv, uScaleB, uRot, uOff)), smoothstep(0.25, 0.75, k));
      } else if (uMode == 2) {
        vec2 a = qa + vec2(uDir * k, 0.0);
        vec2 b = xf(vUv, uScaleB, uRot, uOff) + vec2(uDir * (k - 1.0), 0.0);
        col = inside(b) ? sB(b) : inside(a) ? sA(a) : vec3(0.0);
      } else if (uMode == 3) {
        // 无限推进：A 放大 uScale 倍，中间嵌着 B（边长 uInner）
        vec2 d = (vUv - 0.5) / uScale;
        float h = uInner * 0.5;
        if (abs(d.x) < h && abs(d.y) < h) {
          col = sB(d / uInner + 0.5);
        } else {
          float edge = max(abs(d.x), abs(d.y));
          col = sA(qa);
          // 小窗一圈白边
          if (edge < h * 1.035) col = vec3(0.96);
        }
      } else if (uMode == 4) {
        // 三条竖条，一上一下交替滑进来（错开一点）
        float j = floor(vUv.x * 3.0);
        float e = clamp((k - j * 0.12) / 0.76, 0.0, 1.0);
        e = 1.0 - pow(1.0 - e, 3.0);
        float s = mod(j, 2.0) < 0.5 ? 1.0 : -1.0;
        vec2 b = xf(vUv, uScaleB, 0.0, vec2(0.0)) + vec2(0.0, s * (1.0 - e));
        if (e > 0.0 && inside(b)) col = sB(b);
      } else if (uMode == 5) {
        // 斜条：画面转 18°，切成 5 条，从两边交替插进来
        vec2 d = (vUv - 0.5) * vec2(uAspect, 1.0);
        float c = cos(0.31), si = sin(0.31);
        vec2 r = vec2(c * d.x - si * d.y, si * d.x + c * d.y);
        float j = floor((r.x / (uAspect * 1.2) + 0.5) * 5.0);
        float e = clamp((k - abs(j - 2.0) * 0.1) / 0.7, 0.0, 1.0);
        e = 1.0 - pow(1.0 - e, 4.0);
        float s = mod(j, 2.0) < 0.5 ? 1.0 : -1.0;
        vec2 rr = r + vec2(0.0, s * (1.0 - e) * 2.4);
        vec2 back = vec2(c * rr.x + si * rr.y, -si * rr.x + c * rr.y) / vec2(uAspect, 1.0) + 0.5;
        if (e > 0.0 && inside(back)) col = sB(back);
      }
      gl_FragColor = vec4(col * uDim, 1.0);
      #include <colorspace_fragment>
    }
  `
}

const GRADES = {
  none: {},
  mono: { mono: 1, contrast: 1.15 },
  warm: { tint: new THREE.Color(1.06, 0.97, 0.86), sat: 1.05 },
  cool: { tint: new THREE.Color(0.9, 0.98, 1.08), sat: 0.95 },
  contrast: { contrast: 1.22, sat: 1.12 }
}

/** 白边照片（slam / polaroid）：一块圆角白卡 + 照片面，四周烤一点阴影 */
function printMesh(m, w, h, polaroid) {
  const g = new THREE.Group()
  const border = polaroid ? w * 0.06 : w * 0.035
  const bottom = polaroid ? w * 0.22 : border
  const W = w + border * 2
  const H = h + border + bottom
  const card = new THREE.Mesh(new THREE.BoxGeometry(W, H, 0.008), new THREE.MeshStandardMaterial({ color: '#f6f3ec', roughness: 0.8 }))
  card.position.set(0, (bottom - border) / -2, 0)
  card.castShadow = true
  card.receiveShadow = true
  g.add(card)
  const photo = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: K.mediaTex(m, w / h), roughness: 0.55 }))
  photo.position.z = 0.0045
  g.add(photo)
  return g
}

export async function buildCuts(ctx) {
  const { A, plan, media, seed, env, fov, D, colors } = ctx
  const cfg = ctx.cfg
  const kind = String(cfg.kind || 'flash')
  const grade = GRADES[String(cfg.grade || 'none')] || {}
  ctx.titleMode = 'slam'
  ctx.titlePos = 'center'
  ctx.titleFont = kind === 'title' || kind === 'black' ? 'display' : 'bold'
  const marks = plan.marks.length ? plan.marks : [{ at: 0, media: 0 }]
  const N = marks.length
  const covers = media.map((m) => K.coverVec(m.aspect, A, m.focus))
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#050505')
  scene.environment = env
  scene.environmentIntensity = 0.4
  const camera = new THREE.PerspectiveCamera(fov, A, 0.02, 60)
  camera.position.set(0, 0, D)
  scene.add(camera)
  const key = new THREE.DirectionalLight('#fff6ea', 2.3)
  key.position.set(-1.6, 2.2, 5)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  Object.assign(key.shadow.camera, { left: -A * 1.6, right: A * 1.6, top: 1.8, bottom: -1.8, near: 0.5, far: 14 })
  key.shadow.bias = -0.0003
  scene.add(key, key.target, new THREE.HemisphereLight('#ffffff', '#202020', 0.5))

  /** t 时刻在第几刀（最后一个 at ≤ t 的） */
  const idxAt = (t) => {
    let i = 0
    for (let k = 0; k < N; k += 1) if (marks[k].at <= t) i = k
    return i
  }
  const mediaOf = (i) => media[marks[Math.max(0, Math.min(N - 1, i))].media % media.length]

  // 字卡（title 款）：标题拆成几个词，一个词一屏
  const words = (() => {
    const s = String(ctx.P.title || '').trim() || 'INTRO'
    const parts = /\s/.test(s) ? s.split(/\s+/) : [...s].reduce((acc, ch, i) => {
      const k = Math.floor(i / Math.max(1, Math.ceil([...s].length / 4)))
      acc[k] = (acc[k] || '') + ch
      return acc
    }, [])
    return parts.filter(Boolean).slice(0, 6)
  })()
  const wordTex = words.map((w, i) => {
    const c = K.mkCanvas(1280, Math.round(1280 / A))
    const g = K.ctx2d(c)
    g.fillStyle = i % 2 ? colors.accent : '#0b0b0c'
    g.fillRect(0, 0, c.width, c.height)
    g.fillStyle = i % 2 ? '#0b0b0c' : '#f6f3ec'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    K.fitFont(g, w, 'display', c.width * 0.86, c.height * 0.6, c.height * 0.12)
    g.fillText(w, c.width / 2, c.height * 0.53)
    return K.canvasTex(c, { mip: false })
  })
  /** 第 i 刀放什么：素材，或者（title 款的偶数刀）一个字卡 */
  const srcOf = (i) => {
    if (kind === 'title' && i % 2 === 0 && i < N - 1) return { tex: wordTex[(i / 2) % wordTex.length], cover: new THREE.Vector4(1, 1, 0, 0), word: true }
    const m = mediaOf(i)
    return { tex: m.tex, cover: covers[m.i], m }
  }

  const flatMat = new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.clone(CutShader.uniforms), vertexShader: CutShader.vertexShader, fragmentShader: CutShader.fragmentShader, toneMapped: false })
  flatMat.uniforms.uAspect.value = A
  const flat = new THREE.Mesh(new THREE.PlaneGeometry(2 * A, 2), flatMat)
  scene.add(flat)
  const U = flatMat.uniforms
  const setA = (s) => {
    U.tA.value = s.tex
    U.cA.value = s.cover
  }
  const setB = (s) => {
    U.tB.value = s.tex
    U.cB.value = s.cover
  }

  // 镜头前的交接层（三维款结尾换成素材原样整屏）
  const hH = 2 * Math.tan((fov * Math.PI) / 360)
  const last = srcOf(N - 1)
  const hand = K.fullscreenPlane(hH * A, hH, K.mediaTex(last.m || media[0], A))
  hand.position.set(0, 0, -1)
  hand.material.depthTest = false
  camera.add(hand)

  // ── 三维款的道具 ──
  let cube = null
  let page = null
  let blinds = null
  let prints = null
  let grid = null
  let pol = null
  const three = ['cube', 'page', 'blinds', 'slam', 'polaroid', 'grid'].includes(kind)
  if (kind === 'cube') {
    const mk = () => new THREE.Mesh(new THREE.PlaneGeometry(2 * A, 2), new THREE.MeshBasicMaterial({ toneMapped: false }))
    const group = new THREE.Group()
    group.position.z = -A
    const front = mk()
    front.position.z = A
    const side = mk()
    side.position.x = A
    side.rotation.y = Math.PI / 2
    group.add(front, side)
    scene.add(group)
    cube = { group, front, side }
  }
  if (kind === 'page') {
    const seg = 72
    const geo = new THREE.PlaneGeometry(2 * A, 2, seg, 1)
    geo.translate(A, 0, 0)
    const base = geo.attributes.position.array.slice()
    const frontM = new THREE.MeshStandardMaterial({ roughness: 0.7, side: THREE.FrontSide })
    const backM = new THREE.MeshStandardMaterial({ color: '#efe9de', roughness: 0.85, side: THREE.BackSide })
    const g = new THREE.Group()
    g.position.x = -A
    const f = new THREE.Mesh(geo, frontM)
    const b = new THREE.Mesh(geo, backM)
    f.castShadow = true
    g.add(f, b)
    g.position.z = 0.003
    scene.add(g)
    const under = new THREE.Mesh(new THREE.PlaneGeometry(2 * A, 2), new THREE.MeshStandardMaterial({ roughness: 0.7 }))
    under.receiveShadow = true
    scene.add(under)
    page = { geo, base, frontM, under, g, seg }
  }
  if (kind === 'blinds') {
    const n = A < 1 ? 5 : 8
    const w = (2 * A) / n
    const list = []
    for (let j = 0; j < n; j += 1) {
      const g = new THREE.Group()
      g.position.x = -A + w * (j + 0.5)
      const geoF = new THREE.PlaneGeometry(w, 2)
      const geoB = new THREE.PlaneGeometry(w, 2)
      const f = new THREE.Mesh(geoF, new THREE.MeshStandardMaterial({ roughness: 0.6 }))
      const b = new THREE.Mesh(geoB, new THREE.MeshStandardMaterial({ roughness: 0.6 }))
      b.rotation.y = Math.PI
      f.position.z = 0.004
      b.position.z = -0.004
      g.add(f, b)
      scene.add(g)
      list.push({ g, f, b, j })
    }
    blinds = { list, n, w, cache: new Map() }
  }
  if (kind === 'slam' || kind === 'polaroid') {
    const table = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), K.surfaceMaterial(kind === 'slam' ? 'slate' : 'walnut', seed % 31, { uvScale: 16 }))
    table.receiveShadow = true
    table.position.z = -0.02
    scene.add(table)
    const R = K.rng(seed + 77)
    const ph = A < 1 ? 0.9 : 1.32
    prints = marks.map((mk, i) => {
      const m = mediaOf(i)
      const pw = Math.min(ph * m.aspect, 2 * A * 0.82)
      const g = printMesh(m, pw, pw / m.aspect, kind === 'polaroid')
      g.visible = false
      scene.add(g)
      return { g, rot: (R() - 0.5) * (kind === 'slam' ? 0.24 : 0.14), dx: (R() - 0.5) * 0.24, dy: (R() - 0.5) * 0.14, z: 0.01 + i * 0.012 }
    })
    if (kind === 'polaroid') {
      // 背后垫当前这张的虚化放大
      const blurOf = (m) => {
        const c = K.mkCanvas(64, Math.round(64 / A))
        const g = c.getContext('2d')
        g.filter = 'blur(3px)'
        K.drawCover(g, m.still, -4, -4, c.width + 8, c.height + 8, m.focus)
        return K.canvasTex(c, { mip: false })
      }
      const bgs = media.map(blurOf)
      const bg = new THREE.Mesh(new THREE.PlaneGeometry(2 * A * 1.25, 2 * 1.25), new THREE.MeshBasicMaterial({ toneMapped: false, color: new THREE.Color(0.55, 0.55, 0.55) }))
      bg.position.z = -0.015
      scene.add(bg)
      pol = { bg, bgs }
      table.visible = false
    }
  }
  if (kind === 'grid') {
    const cells = []
    const mkCell = (cols, idx, i) => {
      const gap = 0.014
      const cw = (2 * A) / cols
      const chh = 2 / cols
      const c = idx % cols
      const r = Math.floor(idx / cols)
      const m = mediaOf(i)
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(cw - gap, chh - gap), new THREE.MeshBasicMaterial({ map: K.mediaTex(m, A), toneMapped: false }))
      mesh.position.set(-A + cw * (c + 0.5), 1 - chh * (r + 0.5), 0.002 + i * 0.0005)
      mesh.visible = false
      scene.add(mesh)
      return { mesh, i }
    }
    // 第 0、1 刀整屏；然后 4 格、再 9 格；最后一刀整屏
    const plan2 = []
    for (let i = 0; i < N; i += 1) {
      if (i < 2 || i === N - 1) plan2.push({ i, full: true })
      else if (i < 6) plan2.push({ i, cols: 2, idx: i - 2 })
      else plan2.push({ i, cols: 3, idx: (i - 6) % 9 })
    }
    for (const p of plan2) if (!p.full) cells.push(mkCell(p.cols, p.idx, p.i))
    grid = { cells, plan2 }
  }

  // ── 每帧 ──
  function update(t) {
    const i = idxAt(t)
    const m0 = marks[i]
    const dt = t - m0.at
    const nextAt = i + 1 < N ? marks[i + 1].at : Infinity
    const gap = Math.min(0.6, nextAt - m0.at)
    const toNext = nextAt - t
    const fx = Object.assign({ vignette: 0.32, grain: 0.03 }, grade)
    const hit = (d) => 1 - K.seg(dt, 0, d)
    U.uMode.value = 0
    U.uScale.value = 1
    U.uScaleB.value = 1
    U.uOff.value.set(0, 0)
    U.uRot.value = 0
    U.uDim.value = 1
    setA(srcOf(i))
    flat.visible = !three
    hand.visible = false
    camera.position.set(0, 0, D)
    camera.rotation.set(0, 0, 0)
    const afterEnd = t >= marks[N - 1].at

    if (kind === 'flash') {
      fx.flash = i > 0 || dt < 0.1 ? hit(0.12) * 0.95 : 0
      U.uScale.value = 1 + 0.07 * K.easeOut(1 - K.seg(dt, 0, 0.3)) + 0.01 * dt
    } else if (kind === 'strobe') {
      const f = Math.floor(dt * ctx.fps)
      fx.flash = f === 0 && i % 2 === 0 ? 0.85 : 0
      fx.fade = f === 0 && i % 2 === 1 ? 0.9 : 0
      U.uScale.value = 1.03
    } else if (kind === 'punch') {
      const e = K.easeOut5(K.seg(dt, 0, 0.24))
      U.uScale.value = K.lerp(1.24, 1.0, e) + 0.008 * dt
      fx.radial = 0.14 * (1 - e)
      fx.flash = hit(0.06) * 0.25
    } else if (kind === 'whip') {
      // 下一刀前 0.07 秒开始甩，甩过去 0.07 秒
      const w = 0.075
      if (toNext < w && i + 1 < N) {
        const k = 0.5 * (1 - toNext / w)
        U.uMode.value = 2
        setB(srcOf(i + 1))
        U.uK.value = k
        U.uDir.value = i % 2 ? -1 : 1
        fx.blurX = 0.16 * K.bump(k)
      } else if (dt < w && i > 0) {
        const k = 0.5 + 0.5 * (dt / w)
        U.uMode.value = 2
        setA(srcOf(i - 1))
        setB(srcOf(i))
        U.uK.value = k
        U.uDir.value = (i - 1) % 2 ? -1 : 1
        fx.blurX = 0.16 * K.bump(k)
      }
      U.uScale.value = 1.02
    } else if (kind === 'glitch') {
      const g1 = i > 0 ? hit(0.2) : 0
      const g0 = i + 1 < N && toNext < 0.05 ? 1 - toNext / 0.05 : 0
      fx.glitch = Math.max(g1, g0)
      fx.chroma = 0.025 * fx.glitch + 0.002
      U.uOff.value.set((K.hash(Math.floor(t * ctx.fps), 3, seed) - 0.5) * 0.04 * fx.glitch, 0)
    } else if (kind === 'burn') {
      const w = Math.min(0.5, gap * 0.9)
      if (i > 0 && dt < w / 2) {
        U.uMode.value = 1
        setA(srcOf(i - 1))
        setB(srcOf(i))
        U.uK.value = 0.5 + dt / w
        fx.burn = K.bump(0.5 + dt / w)
        fx.burnPhase = 0.5 + dt / w
      } else if (i + 1 < N && toNext < w / 2) {
        U.uMode.value = 1
        setB(srcOf(i + 1))
        U.uK.value = 0.5 - toNext / w
        fx.burn = K.bump(0.5 - toNext / w)
        fx.burnPhase = 0.5 - toNext / w
      }
      U.uScale.value = 1.04 + 0.02 * Math.sin(t * 0.7)
      fx.grain = 0.06
      fx.vignette = 0.5
    } else if (kind === 'zoom') {
      // 每一段：A 从 1 推到 1/inner 倍，B 在中间长满 —— 到下一刀时 B 正好铺满
      const inner = 0.22
      if (i + 1 < N) {
        const k = K.seg(t, m0.at, nextAt)
        const e = Math.pow(k, 1.8)
        U.uMode.value = 3
        U.uInner.value = inner
        U.uScale.value = Math.exp(Math.log(1 / inner) * e)
        setB(srcOf(i + 1))
        fx.radial = 0.08 * e
      } else U.uScale.value = 1 + 0.03 * dt
    } else if (kind === 'split' || kind === 'slices') {
      const w = Math.min(0.32, gap * 0.85)
      if (i > 0 && dt < w) {
        U.uMode.value = kind === 'split' ? 4 : 5
        setA(srcOf(i - 1))
        setB(srcOf(i))
        U.uK.value = dt / w
        fx.blurY = kind === 'split' ? 0.03 * K.bump(dt / w) : 0
      }
    } else if (kind === 'black') {
      const pre = Math.min(0.18, gap * 0.45)
      if (i + 1 < N && toNext < pre) fx.fade = 1
      const e = K.easeOut5(K.seg(dt, 0, 0.3))
      U.uScale.value = K.lerp(1.16, 1.0, e)
      fx.flash = hit(0.08) * 0.35
    } else if (kind === 'shake') {
      const amp = 0.012 + 0.02 * hit(0.2)
      U.uOff.value.set(K.noise1(t * 9, seed) * amp, K.noise1(t * 9, seed + 5) * amp)
      U.uRot.value = K.noise1(t * 6, seed + 9) * 0.015
      U.uScale.value = 1.06 + 0.1 * K.easeOut(hit(0.22))
      fx.blurX = Math.abs(K.noise1(t * 9, seed + 2)) * 0.01
    } else if (kind === 'title') {
      U.uScale.value = 1 + 0.05 * K.easeOut(hit(0.25))
      fx.flash = hit(0.05) * 0.3
    } else if (kind === 'cube' && cube) {
      const w = Math.min(0.42, gap * 0.9)
      const into = i + 1 < N && toNext < w * 0.7 ? i + 1 : dt < w * 0.3 && i > 0 ? i : -1
      if (into > 0) {
        const k = into === i ? 0.7 + (dt / (w * 0.3)) * 0.3 : (1 - toNext / (w * 0.7)) * 0.7
        const e = K.easeInOut(k)
        const a = srcOf(into - 1)
        const b = srcOf(into)
        cube.front.material.map = K.mediaTexCached(a)
        cube.side.material.map = K.mediaTexCached(b)
        cube.front.material.needsUpdate = true
        cube.side.material.needsUpdate = true
        cube.group.rotation.y = -e * (Math.PI / 2)
        cube.front.material.color.setScalar(K.lerp(1, 0.35, e))
        cube.side.material.color.setScalar(K.lerp(0.35, 1, e))
        cube.front.visible = true
        cube.side.visible = true
        camera.position.z = D + 0.9 * K.bump(e)
        fx.blurX = 0.05 * K.bump(e)
      } else {
        cube.group.rotation.y = 0
        cube.front.material.map = K.mediaTexCached(srcOf(i))
        cube.front.material.color.setScalar(1)
        cube.front.material.needsUpdate = true
        cube.side.visible = false
        cube.front.visible = true
      }
    } else if (kind === 'page' && page) {
      const w = Math.min(0.55, gap * 0.95)
      const turning = i + 1 < N && toNext < w
      const a = srcOf(i)
      const b = srcOf(Math.min(N - 1, i + 1))
      page.frontM.map = K.mediaTexCached(a)
      page.under.material.map = K.mediaTexCached(turning ? b : a)
      page.frontM.needsUpdate = true
      page.under.material.needsUpdate = true
      const k = turning ? 1 - toNext / w : 0
      const e = K.easeInOut(k)
      const pos = page.geo.attributes.position
      const base = page.base
      // 绕左边的书脊翻：离书脊越远的翻得越多（卷起来），翻到一半最弯
      for (let v = 0; v < pos.count; v += 1) {
        const x0 = base[v * 3]
        const d = x0 / (2 * A)
        const curl = e * Math.PI * (1 + 0.55 * Math.sin(Math.PI * e) * (d - 0.5) * 2)
        const ang = Math.min(Math.PI, curl * (0.35 + 0.65 * d) + e * Math.PI * (1 - (0.35 + 0.65 * d)))
        pos.setX(v, Math.cos(ang) * x0)
        pos.setZ(v, Math.sin(ang) * x0 * 0.9)
      }
      pos.needsUpdate = true
      page.geo.computeVertexNormals()
      page.g.visible = true
      if (!turning) page.g.visible = true
    } else if (kind === 'blinds' && blinds) {
      const w = Math.min(0.5, gap * 0.95)
      const turning = i + 1 < N && toNext < w
      const a = srcOf(i)
      const b = srcOf(Math.min(N - 1, i + 1))
      for (const s of blinds.list) {
        s.f.material.map = sliceTex(a, s.j)
        s.b.material.map = sliceTex(b, s.j)
        s.f.material.needsUpdate = true
        s.b.material.needsUpdate = true
        const k = turning ? K.clamp((1 - toNext / w) * 1.35 - s.j * (0.35 / blinds.n), 0, 1) : 0
        s.g.rotation.y = Math.PI * K.easeInOut(k)
        s.g.position.z = 0.25 * K.bump(k)
      }
      camera.position.z = D + 0.15
    } else if ((kind === 'slam' || kind === 'polaroid') && prints) {
      prints.forEach((p, j) => {
        const st = marks[j].at
        const k = K.seg(t, st - 0.12, st)
        p.g.visible = t >= st - 0.12 && (kind === 'slam' || j >= i - 1)
        if (!p.g.visible) return
        const e = kind === 'slam' ? K.easeIn(k) : K.easeOutBack(K.seg(t, st, st + 0.25), 1.4)
        const s = kind === 'slam' ? K.lerp(1.7, 1, e) : K.lerp(0.6, 1, e)
        p.g.scale.setScalar(s)
        p.g.position.set(p.dx, p.dy, p.z + (kind === 'slam' ? (1 - e) * 1.4 : 0.1))
        p.g.rotation.z = p.rot * (kind === 'slam' ? 1 : e)
        // 拍立得：上一张被下一张顶走（往下掉出画面）
        if (kind === 'polaroid' && j < i) {
          const out = K.easeIn(K.seg(t, marks[j + 1].at, marks[j + 1].at + 0.3))
          p.g.position.y -= out * 2.4
          p.g.rotation.z += out * 0.4
          p.g.visible = out < 1
        }
      })
      if (pol) {
        pol.bg.material.map = pol.bgs[mediaOf(i).i]
        pol.bg.material.needsUpdate = true
        fx.flash = hit(0.1) * 0.5
      } else {
        const sh = (1 - K.seg(dt, 0, 0.18)) * 0.03
        camera.position.x += K.noise1(t * 50, 2) * sh
        camera.position.y += K.noise1(t * 50, 7) * sh
        fx.flash = hit(0.05) * 0.2
      }
      camera.position.z = D * 1.02
    } else if (kind === 'grid' && grid) {
      for (const c of grid.cells) {
        const st = marks[c.i].at
        const vis = t >= st && !afterEnd
        c.mesh.visible = vis
        if (vis) c.mesh.scale.setScalar(K.lerp(0.82, 1, K.easeOutBack(K.seg(t, st, st + 0.18), 1.6)))
      }
      const p = grid.plan2[i]
      flat.visible = p.full || i < 2
      if (p.full) {
        U.uScale.value = K.lerp(1.15, 1, K.easeOut5(K.seg(dt, 0, 0.3)))
        fx.flash = i > 0 ? hit(0.08) * 0.4 : 0
      }
      flat.position.z = 0
    }

    // 三维款：最后一刀以后换成素材原样整屏
    if (three && kind !== 'grid') {
      const endK = kind === 'slam' || kind === 'polaroid' ? K.seg(t, marks[N - 1].at + 0.15, marks[N - 1].at + 0.5) : afterEnd ? 1 : 0
      hand.material.opacity = endK
      hand.visible = endK > 0.001
      if (endK >= 1 && kind !== 'slam' && kind !== 'polaroid') {
        if (cube) cube.group.visible = false
      } else if (cube) cube.group.visible = true
    }
    if (kind === 'grid' && afterEnd) flat.visible = true
    // 标题砸进来：画面压暗一点、闪一下
    if (plan.title) {
      const tk = K.seg(t, plan.title.at, plan.title.at + 0.12)
      if (t >= plan.title.at) {
        fx.flash = Math.max(fx.flash || 0, (1 - K.seg(t, plan.title.at, plan.title.at + 0.2)) * 0.6)
        U.uDim.value = K.lerp(1, 0.72, tk)
        if (hand.visible) hand.material.color.setScalar(K.lerp(1, 0.72, tk))
      }
    }
    return fx
  }

  // 竖条的贴图：每张素材按条切（缓存）
  function sliceTex(src, j) {
    const key = `${src.word ? 'w' : 'm'}${src.m ? src.m.i : wordTex.indexOf(src.tex)}|${j}`
    let tex = blinds.cache.get(key)
    if (!tex) {
      tex = src.tex.clone()
      tex.needsUpdate = true
      const c = src.cover
      const n = blinds.n
      tex.repeat.set(c.x / n, c.y)
      tex.offset.set(c.z + (c.x * j) / n, c.w)
      blinds.cache.set(key, tex)
    }
    return tex
  }
  return { scene, camera, update, fadeIn: false }
}
