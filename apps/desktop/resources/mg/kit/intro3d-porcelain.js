/**
 * intro3d-porcelain.js —— 瓷器与金属展台（make_porcelain_scene，shared/porcelainType.ts）：
 * 平视正对的镜头（机位和取景中心一样高，不俯拍），平面摄影棚（地面 + 圆弧过渡 + 后墙，一种颜色），正面一盏平光 + 头顶聚光灯（带阴影，暗场里还有看得见的光柱）；
 * 地面上嵌着圆台：台面和地面齐平，只留一圈细缝，台下是黑的坑 —— 圆台能自己转、像翻板一样翻过去、降进坑里再升上来。
 * 不穿模：台上的东西按网格实际量（IT.measureProp）—— 翻板的圆台半径 ≥ 这一对离转轴最远的点（翻过去扫的是一个球），坑比它深，
 * 地面后沿 / 后墙在每个洞后面再留 0.35 米；转台 / 升降按水平占地。自检：tmp-audit/porcelain-clip.mjs。
 *
 * 台上的一个出场是「一对」：一件比人大的瓷器（≈ 2.45 米）/ 金属（巨型元宝、立着的大锭），抠好的人（≈ 1.74 米）站在它正前方；
 * 不给人就只有那件东西。模型和贴图在 intro3d-porcelain-items.js（makePair）。
 *
 * 世界：地面 y = 0，1 单位 = 1 米。
 * 导演（DIRECTORS[cfg.seq]）：swap 一个台把这一对换成下一对（via：flip 翻板 / spin 高速旋转 / screen 屏风 / lift 升降 / blackout 熄灯 / smoke 烟雾 / scan 光环扫描 / shatter 碎瓷）、
 * row 一排平移（walk = 人跟着镜头走、经过每件瓷器换一套造型）、arc 弧形、carousel 大转台、grid 多宝格、solo 单件、set 几个台同时摆着（对瓶 / 对比 / 阵列）、rain 元宝雨、stack 金砖垒起。
 * 每一帧只由时间决定（plan.marks：at–end 换上来，end–hold 停住看），可以随便抽帧、分段并行渲染。
 */
import * as THREE from 'three'
import * as K from './intro3d-kit.js'
import * as IT from './intro3d-porcelain-items.js'

const STUDIOS = {
  paper: { floor: '#e2dbce', wall: '#ddd6ca', env: '#6b6660', envI: 0.7, fill: 1 },
  gray: { floor: '#c2c4c7', wall: '#b9bbbe', env: '#5d6064', envI: 0.7, fill: 1 },
  warm: { floor: '#d9c0a3', wall: '#d2b899', env: '#6a5c50', envI: 0.7, fill: 1 },
  dark: { floor: '#6c6d70', wall: '#46474a', env: '#3a3a3c', envI: 0.45, fill: 0.2 },
  black: { floor: '#4a4a4c', wall: '#242425', env: '#2e2e30', envI: 0.35, fill: 0.12 },
  red: { floor: '#8a1a1e', wall: '#7c161a', env: '#5a3a34', envI: 0.6, fill: 0.62 },
  ink: { floor: '#4a5a72', wall: '#2c3a50', env: '#38404c', envI: 0.45, fill: 0.26 }
}
const GAP = 0.012
const TH = 0.06

export async function buildPorcelain(ctx) {
  const { A, plan, media, seed, renderer, fov } = ctx
  const cfg = ctx.cfg
  const P = ctx.P
  const total = Number(plan.total) || 8
  const B = plan.beats || {}
  const portrait = A < 1
  const slots = Array.isArray(plan.slots) && plan.slots.length ? plan.slots : [{ kind: 'item', id: 'qinghua', itemKind: 'vase', family: 'porcelain', name: '青花缠枝莲纹梅瓶', short: '青花', sub: '青花 · 梅瓶', disc: '#1f3f8c', line: '#e9eef7' }]
  const marks = Array.isArray(plan.marks) && plan.marks.length ? plan.marks : [{ at: 0.6, end: 0.6, hold: total - 1, slot: 0 }]
  const setupB = B.setup || { at: 0, end: marks[0].at }
  const bodyB = B.body || { at: setupB.end, end: marks[marks.length - 1].hold }
  const finB = B.finale || { at: bodyB.end, end: total - 0.2 }
  const seq = String(cfg.seq || 'swap')
  const spinOn = cfg.spin !== 'off'
  const labelsOn = cfg.labels !== 'off'
  const beamOn = cfg.beam === 'on'
  const walk = seq === 'row' && Boolean(cfg.walk)
  const persons = (Array.isArray(P.persons) ? P.persons : []).map((i) => media[i]).filter(Boolean)
  ctx.titleMode = 'rise'
  ctx.titlePos = 'upper'
  ctx.titleFont = 'serif'
  renderer.localClippingEnabled = true

  // ── 摄影棚 ──
  const firstItem = slots.find((s) => s.kind === 'item')
  let studio = STUDIOS[String(cfg.studio)] || STUDIOS.paper
  if (cfg.studio === 'match' && firstItem) {
    const c = new THREE.Color(firstItem.disc)
    studio = { floor: `#${c.clone().lerp(new THREE.Color('#ffffff'), 0.8).getHexString()}`, wall: `#${c.clone().lerp(new THREE.Color('#ffffff'), 0.74).getHexString()}`, env: '#66625c', envI: 0.7, fill: 1 }
  }
  // 浅色摄影棚上白字看不清：没指定标题颜色时用第一件东西的台面色（压暗一点），和台上配色一致
  if (studio.fill >= 0.9 && !(P.colors && typeof P.colors.title === 'string')) {
    const c = new THREE.Color(firstItem ? firstItem.disc : '#2a2622')
    const hsl = { h: 0, s: 0, l: 0 }
    c.getHSL(hsl)
    if (hsl.l > 0.42) c.setHSL(hsl.h, hsl.s, 0.36)
    ctx.colors.title = `#${c.getHexString()}`
  }
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(studio.wall)
  const targets = []
  scene.environment = IT.studioEnv(renderer, studio.env, 1, targets)
  scene.environmentIntensity = studio.envI
  // 金属单独一张亮的柔光箱环境（建道具之前设好）
  const hasMetal = slots.some((s) => s.kind === 'item' && s.family === 'metal') || seq === 'rain' || seq === 'stack'
  const metal = IT.createMetalLighting(hasMetal ? IT.studioEnv(renderer, '#7d7a75', 1.25, targets) : null)
  const camera = new THREE.PerspectiveCamera(fov, A, 0.05, 200)
  scene.add(camera)
  const T15 = Math.tan((fov * Math.PI) / 360)

  // ── 灯：正面平光 + 天光 + 头顶聚光（带阴影）──
  const fillBase = studio.fill * (seq === 'set' ? 0.62 : 1)
  const hemi = new THREE.HemisphereLight('#ffffff', studio.floor, 1)
  const front = new THREE.DirectionalLight('#ffffff', 1)
  front.position.set(0, 2.6, 10)
  front.target.position.set(0, 0.9, 0)
  scene.add(hemi, front, front.target)
  const spotColor = new THREE.Color('#fff3e0')
  const spot = new THREE.SpotLight(spotColor, 1, 0, 0.34, 0.55, 0)
  spot.position.set(0, 6.2, 2.6)
  spot.target.position.set(0, 0.6, 0)
  spot.castShadow = true
  spot.shadow.mapSize.set(2048, 2048)
  spot.shadow.camera.near = 1.5
  spot.shadow.camera.far = 18
  spot.shadow.bias = -0.0002
  spot.shadow.normalBias = 0.025
  scene.add(spot, spot.target)
  const LV = { fill: 1, spot: 1, env: 1 }
  const SPOT_I = fillBase < 0.5 ? 3.2 : 2.0
  function applyLights() {
    hemi.intensity = (0.95 * fillBase + 0.12) * LV.fill
    front.intensity = (1.55 * fillBase + 0.2) * LV.fill
    spot.intensity = SPOT_I * LV.spot
    scene.environmentIntensity = studio.envI * K.lerp(0.01, 1, LV.env)
    metal.setLevel(K.lerp(0.01, 1, LV.env))
  }
  /** 一盏不带阴影的池灯（一排的每个台、多宝格每一格） */
  function poolLight(x, z, aimY = 0.6, o = {}) {
    const s = new THREE.SpotLight(spotColor, 0, 0, o.angle ?? 0.34, o.penumbra ?? 0.6, 0)
    s.position.set(x, o.y ?? 6.0, z + (o.dz ?? 2.4))
    s.target.position.set(x, aimY, z)
    scene.add(s, s.target)
    return { light: s, base: o.intensity ?? SPOT_I * 0.85 }
  }

  // ── 光柱（看得见的聚光灯锥）──
  const beamMat = () =>
    new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color('#fff1d8') }, uOpacity: { value: 0.0 } },
      vertexShader: 'varying vec3 vN; varying vec3 vV; varying float vY; void main(){ vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); vY = uv.y; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform vec3 uColor; uniform float uOpacity; varying vec3 vN; varying vec3 vV; varying float vY; void main(){ float f = abs(dot(normalize(vN), normalize(vV))); float a = pow(f, 2.0) * uOpacity * mix(0.08, 1.0, vY); gl_FragColor = vec4(uColor * a, a); }',
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    })
  function makeBeam(light) {
    const mesh = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 64, 1, true), beamMat())
    mesh.renderOrder = 8
    scene.add(mesh)
    const v = new THREE.Vector3()
    return {
      set(op) {
        const from = light.position
        const to = light.target.position
        v.subVectors(from, to)
        const len = v.length()
        const r = len * Math.tan(light.angle) * 0.92
        mesh.scale.set(r, len, r)
        mesh.position.addVectors(from, to).multiplyScalar(0.5)
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize())
        mesh.material.uniforms.uOpacity.value = op
        mesh.visible = op > 0.002
      }
    }
  }
  const heroBeam = beamOn && seq !== 'row' ? makeBeam(spot) : null

  // ── 圆台 ──
  const holes = []
  const discs = []
  const hazardOn = Boolean(cfg.hazard)
  function setFace(mat, slot) {
    const disc = slot ? slot.disc : '#6a645c'
    const line = slot ? slot.line : '#a8a196'
    const key = `${disc}|${line}|${hazardOn ? 1 : 0}`
    if (mat.userData.key === key) return
    mat.userData.key = key
    mat.map = IT.discTexture(disc, line, hazardOn)
    mat.needsUpdate = true
  }
  function makeDisc(x, z, R, o = {}) {
    const pivot = new THREE.Group()
    pivot.userData.pcLabel = `disc${discs.length}`
    const base = new THREE.Vector3(x, -TH / 2, z)
    pivot.position.copy(base)
    scene.add(pivot)
    const side = new THREE.MeshStandardMaterial({ color: '#1b1b1d', roughness: 0.5, metalness: 0.4 })
    const topMat = new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.05 })
    const botMat = new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.05 })
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(R, R, TH, 160, 1, false), [side, topMat, botMat])
    mesh.receiveShadow = true
    mesh.castShadow = true
    pivot.add(mesh)
    const top = new THREE.Group()
    top.position.y = TH / 2
    pivot.add(top)
    const bot = new THREE.Group()
    bot.position.y = -TH / 2
    if (o.axis === 'z') bot.rotation.z = Math.PI
    else bot.rotation.x = Math.PI
    pivot.add(bot)
    if (o.hole !== false) holes.push({ x, z, r: R + GAP, depth: o.depth ?? 2.4 })
    const d = {
      pivot,
      top,
      bot,
      R,
      x,
      z,
      base,
      faces(a, b) {
        setFace(topMat, a)
        setFace(botMat, b || a)
      },
      reset() {
        pivot.position.copy(base)
        pivot.rotation.set(0, 0, 0)
      }
    }
    discs.push(d)
    return d
  }

  // ── 房间：地面（在圆台的位置挖洞）+ 圆弧过渡 + 后墙；洞下面是黑的坑 ──
  let zWall = seq === 'grid' ? -1.9 : seq === 'carousel' ? -4.2 : -3.6
  function buildRoom() {
    const X = 80
    const ZF = 40
    const coveR = 1.4
    const zb = zWall + coveR
    const sh = new THREE.Shape()
    sh.moveTo(-X, -ZF)
    sh.lineTo(X, -ZF)
    sh.lineTo(X, -zb)
    sh.lineTo(-X, -zb)
    sh.closePath()
    for (const h of holes) {
      const p = new THREE.Path()
      p.absarc(h.x, -h.z, h.r, 0, Math.PI * 2, true)
      sh.holes.push(p)
    }
    const fg = new THREE.ShapeGeometry(sh, 128)
    fg.rotateX(-Math.PI / 2)
    const floor = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ color: studio.floor, roughness: 0.82, metalness: 0 }))
    floor.receiveShadow = true
    floor.userData.pcEnv = true
    scene.add(floor)
    // 房间尺寸（穿模自检用：地面后沿 zb、圆弧半径、后墙、每个洞）
    scene.userData.pcRoom = { holes, zWall, coveR, zb }
    // 圆弧 + 后墙：一条横着拉长的带子（顶点色从地面色过渡到墙色）
    const prof = []
    for (let i = 0; i <= 18; i += 1) {
      const b = (i / 18) * (Math.PI / 2)
      prof.push([coveR - coveR * Math.cos(b), zb - coveR * Math.sin(b), Math.cos(b), Math.sin(b), i / 18])
    }
    prof.push([60, zWall, 0, 1, 1])
    const pos = []
    const nor = []
    const col = []
    const fc = new THREE.Color(studio.floor)
    const wc = new THREE.Color(studio.wall)
    const tmp = new THREE.Color()
    for (const [y, z, ny, nz, k] of prof) {
      tmp.copy(fc).lerp(wc, K.smooth(k))
      for (const x of [-X, X]) {
        pos.push(x, y, z)
        nor.push(0, ny, nz)
        col.push(tmp.r, tmp.g, tmp.b)
      }
    }
    const idx = []
    for (let j = 0; j < prof.length - 1; j += 1) {
      const a = j * 2
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
    const wg = new THREE.BufferGeometry()
    wg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    wg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
    wg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    wg.setIndex(idx)
    const wall = new THREE.Mesh(wg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }))
    wall.receiveShadow = true
    wall.userData.pcEnv = true
    scene.add(wall)
    // 坑壁：洞口一圈深灰，往下半米就黑了（顶点色渐变，看得出是个洞而不是一块灰板）；坑底几乎黑
    const pitMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.BackSide, envMapIntensity: 0.12 })
    const pitBot = new THREE.MeshStandardMaterial({ color: '#050506', roughness: 1, envMapIntensity: 0.05 })
    const lip = new THREE.Color('#4a4a50')
    const deep = new THREE.Color('#040405')
    for (const h of holes) {
      const pg = new THREE.CylinderGeometry(h.r, h.r, h.depth, 128, 16, true)
      const pp = pg.attributes.position
      const cols = []
      const c = new THREE.Color()
      for (let i = 0; i < pp.count; i += 1) {
        const below = h.depth / 2 - pp.getY(i)
        c.copy(lip).lerp(deep, K.smooth(K.clamp(below / 0.55, 0, 1)))
        cols.push(c.r, c.g, c.b)
      }
      pg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3))
      const pit = new THREE.Mesh(pg, pitMat)
      pit.position.set(h.x, -h.depth / 2, h.z)
      pit.receiveShadow = true
      pit.userData.pcEnv = true
      scene.add(pit)
      const pb = new THREE.Mesh(new THREE.CircleGeometry(h.r, 64), pitBot)
      pb.userData.pcEnv = true
      pb.rotation.x = -Math.PI / 2
      pb.position.set(h.x, -h.depth, h.z)
      scene.add(pb)
    }
  }

  // ── 台上的东西：一对（大东西 + 正前方的人）/ 只有东西 / 只有人（对瓶中间）──
  const fallbackPerson = () => {
    const c = K.placeholderCanvas(0, 540, 960)
    const tex = new THREE.CanvasTexture(c)
    tex.colorSpace = THREE.SRGBColorSpace
    return { tex, aspect: 0.5625 }
  }
  const personMedia = (k) => persons[k % Math.max(1, persons.length)] || fallbackPerson()
  function propOf(slot, k, o = {}) {
    if (slot.kind === 'person') return IT.makePerson(personMedia(slot.person))
    const withPerson = slot.person !== undefined && !o.noPerson
    return IT.makePair(slot, seed + k * 17, withPerson ? personMedia(slot.person) : null, metal)
  }
  const props = slots.map((s, k) => propOf(s, k, { noPerson: walk }))
  props.forEach((p, k) => {
    p.group.userData.pcLabel = `#${k}${slots[k].kind === 'person' ? '人' : slots[k].id}`
  })
  // 按网格实际量占地（瓶子按自己转一圈扫过的范围、人只算不透明的那一块）：
  // foot = 水平最远（转台 / 升降的洞要多大），reach = 离翻板转轴最远（翻板的洞要多大，不然翻的时候扫进地里），back / front = 往后 / 往前伸多远（屏风）
  for (const p of props) {
    const m = IT.measureProp(p, TH / 2)
    p.foot = m.foot
    p.reach = m.reach
    p.back = Math.max(0.05, -m.zMin)
    p.front = Math.max(0.05, m.zMax)
    p.xMax = m.xMax
    // 只量那件东西（碎瓷的碎片别落到它脚下）：holder 坐标
    p.itemM = p.item && p.holder ? IT.measureProp({ group: p.holder, spinGroup: p.spinGroup }) : null
  }
  const maxFoot = Math.max(...props.map((p) => p.foot || 0.4))
  const maxReach = Math.max(...props.map((p) => p.reach || 1))
  const maxH = Math.max(...props.map((p) => p.h))
  /** 挂到某个父节点上（null = 不显示） */
  function mount(prop, parent) {
    if (!prop) return
    const g = prop.group
    if (g.parent === parent) return
    if (g.parent) g.parent.remove(g)
    if (parent) parent.add(g)
  }
  const show = (prop, item, person) => {
    if (prop.showItem) prop.showItem(item)
    if (prop.showPerson) prop.showPerson(person)
  }
  const spinRate = (Math.PI * 2) / 14
  /** yaw0 = 整对朝向（人正对镜头）；瓶子自己在原地慢慢转（有人时大元宝 / 立锭不转） */
  function idle(prop, t, k, yaw0 = 0, dirSign = 1) {
    if (!prop) return
    prop.group.rotation.y = yaw0
    if (prop.spinGroup) prop.spinGroup.rotation.y = spinOn ? dirSign * (t * spinRate + k * 0.9) : 0
  }
  function personLevel(local = 1) {
    const l = Math.max(LV.fill, 0.8 * LV.spot) * local
    for (const p of props) p.setLevel(0.02 + 0.98 * K.clamp(l, 0, 1))
  }
  // 主聚光照得下最大的一对
  spot.angle = K.clamp(Math.atan((maxFoot + 0.9) / 5.6), 0.32, 0.62)

  // ── 取景：平视正对（机位高度 = 取景中心高度）──
  const MINW = 1.85
  function frameOf(k) {
    const p = props[k]
    if (!p) return { cy: 1.2, vh: 2.9, minW: MINW }
    const top = p.h + 0.32
    const bot = -0.32
    return { cy: (top + bot) / 2, vh: top - bot, minW: Math.max(MINW, 2 * (p.foot || 0.4) + 0.5) }
  }
  function view(x, z, cy, vh, o = {}) {
    let h = vh
    const minW = o.minW ?? MINW
    if (h * A < minW) h = minW / A
    const d = h / (2 * T15)
    return { pos: new THREE.Vector3(x, cy, z + d), look: new THREE.Vector3(x, cy, z) }
  }
  const viewF = (x, f, scale = 1) => view(x, 0, f.cy, f.vh * scale, { minW: f.minW * scale })
  const lerpView = (a, b, k) => ({ pos: a.pos.clone().lerp(b.pos, k), look: a.look.clone().lerp(b.look, k) })

  // ── 时间 ──
  function locate(t) {
    let k = 0
    for (let i = 0; i < marks.length; i += 1) if (t >= marks[i].at) k = i
    const m = marks[k]
    const inAct = t < m.end && m.end > m.at + 1e-4
    return { k, m, inAct, p: inAct ? K.seg(t, m.at, m.end) : 1 }
  }
  /** 第 k 个出场的标签透明度：到了以后淡入，下一个开始换时淡出 */
  function capAlpha(k, t) {
    const m = marks[k]
    if (!m) return 0
    const next = marks[k + 1]
    const inA = K.smooth(K.seg(t, m.end + 0.12, m.end + 0.45))
    const outA = next ? 1 - K.smooth(K.seg(t, next.at - 0.25, next.at)) : 1
    return inA * outA
  }

  // ── 名字标签（贴在镜头前的一张卡）──
  const halfH = T15
  const halfW = T15 * A
  const caps = new Map()
  function capMesh(k) {
    if (caps.has(k)) return caps.get(k)
    const s = slots[k]
    if (!s || s.kind !== 'item') return null
    const c = IT.captionCanvas(s, portrait, studio.fill >= 0.9)
    const tex = K.canvasTex(c, { mip: false })
    const hh = (portrait ? 0.075 : 0.125) * (c.height / 210) * halfH * 2
    const ww = hh * (c.width / c.height)
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(ww, hh), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false }))
    mesh.renderOrder = 60
    const mx = portrait ? 0 : -halfW + ww / 2 + halfW * 0.06
    // 竖屏放到最底下（中间是人和瓷器），横屏放左下角
    const my = portrait ? -halfH + hh / 2 + halfH * 0.05 : -halfH + hh / 2 + halfH * 0.08
    mesh.position.set(mx, my, -1)
    camera.add(mesh)
    caps.set(k, mesh)
    return mesh
  }
  const capShown = new Map()
  function showCaption(k, a) {
    const s = slots[k]
    if (!s || s.kind !== 'item') return
    if (!labelsOn && !s.toxic) return
    capShown.set(k, Math.max(capShown.get(k) || 0, a))
  }
  function flushCaptions() {
    for (const [k, mesh] of caps) {
      const a = capShown.get(k) || 0
      mesh.material.opacity = a
      mesh.visible = a > 0.003
    }
    for (const [k, a] of capShown) {
      if (a > 0.003 && !caps.has(k)) {
        const m = capMesh(k)
        if (m) {
          m.material.opacity = a
          m.visible = true
        }
      }
    }
    capShown.clear()
  }

  // ── 烟团（大小跟着这一对）──
  function makeSmoke(R, Hh, n = 40) {
    const r = K.rng(seed + 333)
    const group = new THREE.Group()
    scene.add(group)
    const puffs = []
    const s = Math.max(1, Hh / 1.7)
    for (let i = 0; i < n; i += 1) {
      const mat = new THREE.SpriteMaterial({ map: IT.smokeTexture(), transparent: true, depthWrite: false, opacity: 0, color: '#f4f1ec' })
      mat.rotation = r() * Math.PI * 2
      const sp = new THREE.Sprite(mat)
      sp.renderOrder = 9
      group.add(sp)
      const a = r() * Math.PI * 2
      const rr = Math.sqrt(r()) * R * 0.75
      puffs.push({ sp, mat, x: Math.cos(a) * rr, z: Math.sin(a) * rr * 0.8 + R * 0.25, y: 0.08 + r() * Hh, vx: Math.cos(a) * (0.25 + r() * 0.45) * s, vz: Math.sin(a) * 0.3 + 0.12, vy: (0.08 + r() * 0.3) * s, t0: r() * 0.16, size: (0.75 + r() * 0.7) * s })
    }
    return {
      /** τ = 腾起后几秒，dur = 一共多久 */
      set(tau, dur) {
        for (const p of puffs) {
          const T = tau - p.t0
          if (T <= 0 || T > dur + 0.5) {
            p.sp.visible = false
            continue
          }
          p.sp.visible = true
          const grow = 1 - Math.exp(-T / 0.3)
          p.sp.position.set(p.x + p.vx * grow * 0.9, p.y + p.vy * T, p.z + p.vz * grow * 0.9)
          p.sp.scale.setScalar(p.size * (0.4 + 0.9 * grow))
          const op = K.smooth(T / 0.12) * (1 - K.smooth(K.seg(T, dur * 0.45, dur + 0.4)))
          p.mat.opacity = 0.92 * op
          const l = 0.25 + 0.75 * Math.max(LV.fill, LV.spot * 0.8)
          p.mat.color.setRGB(0.96 * l, 0.95 * l, 0.93 * l)
        }
      }
    }
  }

  // ── 金光（元宝表面一闪一闪）──
  function makeGlints(item, n = 9) {
    const r = K.rng(seed + 919)
    const list = []
    for (let i = 0; i < n; i += 1) {
      const mat = new THREE.SpriteMaterial({ map: IT.starTexture(), transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, opacity: 0 })
      const sp = new THREE.Sprite(mat)
      sp.renderOrder = 20
      const a = (r() - 0.5) * 2.2
      const yy = 0.15 + r() * 0.85
      sp.position.set(Math.sin(a) * item.w * 0.75 * (1 - yy * 0.3), item.h * yy, Math.cos(a) * item.w * 0.45 + 0.05)
      item.group.add(sp)
      list.push({ sp, mat, period: 1.4 + r() * 1.6, phase: r() * 3, size: (0.12 + r() * 0.14) * Math.max(1, item.h / 0.7) })
    }
    return {
      set(t, on) {
        for (const g of list) {
          const ph = ((t + g.phase) % g.period) / g.period
          const k = on * Math.pow(K.bump(K.seg(ph, 0, 0.22)), 1.5)
          g.mat.opacity = k
          g.sp.scale.setScalar(g.size * (0.4 + k))
          g.mat.rotation = t * 0.8
          g.sp.visible = k > 0.01
        }
      }
    }
  }

  const fxOut = {}
  const resetFx = () => {
    for (const k of Object.keys(fxOut)) delete fxOut[k]
  }

  // ════ 导演 ════════════════════════════════════════════════════════

  /** 一个圆台：这一对换成下一对 */
  function dirSwap() {
    const via = String(cfg.via || 'flip')
    const axis = cfg.axis === 'z' ? 'z' : 'x'
    const dir = Number(cfg.dir) < 0 ? -1 : 1
    const backExt = Math.max(...props.map((p) => p.back))
    const frontExt = Math.max(...props.map((p) => p.front))
    const zOff = via === 'screen' ? backExt + 0.08 : 0
    const xExt = Math.max(...props.map((p) => p.xMax || 0.4))
    // 翻板：这一对（和挂在背面的下一对）跟着圆台绕台面下的转轴翻，扫过的是半径 reach 的球 —— 圆台得比它大，不然翻的时候扫进地里
    const R = via === 'screen' ? Math.max(Math.hypot(xExt, zOff + frontExt), maxFoot) + 0.12 : via === 'flip' ? maxReach + 0.1 : maxFoot + 0.12
    const D = maxH + 0.4
    const disc = makeDisc(0, 0, R, { axis, depth: via === 'lift' ? D + 0.6 : via === 'flip' ? maxReach + 0.35 : 2.4 })
    // 屏风：台面直径上立一扇比最高的那件还高的屏风（前后两面各贴一张，跟着前后那一对的颜色）
    let screen = null
    let frontM = null
    let backM = null
    if (via === 'screen') {
      const sw = R * 1.96
      const sh = maxH + 0.45
      const mats = [0, 1, 2, 3, 4, 5].map(() => new THREE.MeshStandardMaterial({ color: '#3d1e14', roughness: 0.45 }))
      mats[4] = new THREE.MeshStandardMaterial({ roughness: 0.6 })
      mats[5] = new THREE.MeshStandardMaterial({ roughness: 0.6 })
      screen = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, 0.06), mats)
      screen.position.y = sh / 2
      screen.castShadow = true
      screen.receiveShadow = true
      disc.top.add(screen)
      frontM = new THREE.Group()
      frontM.position.z = zOff
      backM = new THREE.Group()
      backM.position.z = -zOff
      backM.rotation.y = Math.PI
      disc.top.add(frontM, backM)
      screen.userData.set = (a, b) => {
        for (const [m, s] of [
          [mats[4], a],
          [mats[5], b]
        ]) {
          const key = s ? `${s.disc}|${s.line}` : 'none'
          if (m.userData.key === key) continue
          m.userData.key = key
          m.map = IT.screenTexture(s ? s.disc : '#6a645c', s ? s.line : '#a8a196')
          m.needsUpdate = true
        }
      }
    }
    const smoke = via === 'smoke' || via === 'shatter' ? makeSmoke(R, maxH) : null
    // 光环扫描：一圈亮环 + 一片发光的圆面，裁切平面跟着它走
    let ring = null
    let glow = null
    const keepBelow = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e3)
    const keepAbove = new THREE.Plane(new THREE.Vector3(0, 1, 0), 1e3)
    if (via === 'scan') {
      const rr = maxFoot + 0.1
      ring = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.016, 12, 160), new THREE.MeshBasicMaterial({ color: '#cfe8ff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }))
      ring.rotation.x = Math.PI / 2
      ring.renderOrder = 10
      scene.add(ring)
      const gc = K.mkCanvas(256, 256)
      const gg = gc.getContext('2d')
      const gr = gg.createRadialGradient(128, 128, 0, 128, 128, 128)
      gr.addColorStop(0, 'rgba(190,225,255,0.55)')
      gr.addColorStop(0.75, 'rgba(160,210,255,0.22)')
      gr.addColorStop(1, 'rgba(160,210,255,0)')
      gg.fillStyle = gr
      gg.fillRect(0, 0, 256, 256)
      glow = new THREE.Mesh(new THREE.CircleGeometry(rr * 1.12, 64), new THREE.MeshBasicMaterial({ map: K.canvasTex(gc, { mip: false }), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }))
      glow.rotation.x = -Math.PI / 2
      glow.renderOrder = 11
      scene.add(glow)
    }
    // 碎瓷：每件瓶子一套碎片（用到才切），挂在那一对放瓶子的位置上
    const shardSets = new Map()
    const isVase = (k) => Boolean(slots[k] && slots[k].kind === 'item' && slots[k].itemKind === 'vase' && props[k].item)
    // 碎片落在哪：在这件瓶子的 holder 坐标里，避开每一对的人站的那一条（碎片躺在立牌上像插进腿里）、
    // 别的东西的脚下（下一件瓶子 / 元宝 / 锭），也别落到后墙的圆弧上、别飞出圆台外太远
    const shardsOf = (k) => {
      if (!shardSets.has(k)) {
        const zi = props[k].holder.position.z
        const keep = []
        const circles = []
        props.forEach((p, j) => {
          if (p.person) {
            const b = p.person.mesh.userData.box
            const zp = p.person.group.position.z - zi
            // 人站的那条线，连同人前面（镜头和人之间，碎片会挡住人）
            keep.push({ x0: b.x0 - 0.05, x1: b.x1 + 0.05, z0: zp - 0.08, z1: zp + 0.9 })
          }
          if (j === k || !p.itemM) return
          const dz = p.holder.position.z - zi
          if (p.item.kind === 'vase') circles.push({ x: 0, z: dz, r: p.itemM.foot + 0.04 })
          else keep.push({ x0: -p.itemM.xMax - 0.04, x1: p.itemM.xMax + 0.04, z0: dz + p.itemM.zMin - 0.04, z1: dz + p.itemM.zMax + 0.04 })
        })
        const s = IT.makeShards(props[k].item, seed + k * 7, 84, { rIn: props[k].itemM.foot + 0.08, rOut: Math.max(2.6, R + 0.6), keep, circles, zMin: zWall + 1.4 + 0.25 - zi })
        props[k].holder.add(s.group)
        shardSets.set(k, s)
      }
      return shardSets.get(k)
    }
    const spinAt = (t, k) => (spinOn && props[k].spinGroup ? t * spinRate + k * 0.9 : 0)
    // 旋转变身：转到侧面（立牌刚好是一条线）那一下换
    const TURNS = 4
    const yawF = (p) => TURNS * Math.PI * 2 * (p - Math.sin(Math.PI * 2 * p) / (Math.PI * 2))
    let pSwap = 0.5
    {
      const target = TURNS * Math.PI + Math.PI / 2
      let lo = 0.3
      let hi = 0.75
      for (let i = 0; i < 40; i += 1) {
        const mid = (lo + hi) / 2
        if (yawF(mid) < target) lo = mid
        else hi = mid
      }
      pSwap = (lo + hi) / 2
    }
    // 取景要看得到整个圆台；竖屏画面窄，翻板的大圆台两边可以出画（不然人太小）
    const discW = portrait ? Math.min(2 * R + 0.4, 2.9) : 2 * R + 0.4
    const frames = slots.map((s, k) => {
      const f = frameOf(k)
      return { ...f, minW: Math.max(f.minW, discW) }
    })
    const clipOf = new Map()
    function setScan(k, mode, y) {
      const p = props[k]
      if (!p) return
      if (mode === 'none') {
        if (clipOf.get(k)) {
          p.setClip(null)
          clipOf.set(k, null)
        }
        return
      }
      const plane = mode === 'below' ? keepBelow : keepAbove
      if (clipOf.get(k) !== plane) {
        p.setClip([plane])
        clipOf.set(k, plane)
      }
      plane.constant = mode === 'below' ? y : -y
    }

    return {
      update(t) {
        const { k, m, inAct, p } = locate(t)
        disc.reset()
        const a = k - 1
        for (const pr of props) {
          mount(pr, null)
          show(pr, true, true)
        }
        for (const s of shardSets.values()) s.group.visible = false
        const dur = m.end - m.at
        if (!inAct || k === 0) {
          // 停住：台上是第 k 对，背面（翻板 / 屏风）是下一对
          const nb = k + 1 < slots.length ? k + 1 : -1
          if (via === 'screen') {
            mount(props[k], frontM)
            if (nb >= 0) mount(props[nb], backM)
            screen.userData.set(slots[k], slots[nb] || slots[k])
          } else mount(props[k], disc.top)
          if (via === 'flip' && nb >= 0) mount(props[nb], disc.bot)
          disc.faces(slots[k], via === 'flip' && nb >= 0 ? slots[nb] : slots[k])
          if (via === 'flip' && k > 0) {
            const tau = t - m.end
            if (tau < 0.5) {
              // 落定晃一下：台边起伏 ≈ 5 厘米（大圆台角度要小一点）
              const w = -dir * Math.min(0.05, 0.05 / R) * Math.sin((tau / 0.5) * Math.PI) * (1 - tau / 0.5)
              if (axis === 'x') disc.pivot.rotation.x = w
              else disc.pivot.rotation.z = -w
            }
          }
          if (via === 'scan') for (let i = 0; i < props.length; i += 1) setScan(i, 'none')
          // 碎瓷：上一件碎在地上的碎片还躺着，下一次开始换时淡掉
          if (via === 'shatter' && k > 0 && isVase(k - 1)) {
            const A0 = props[k - 1]
            mount(A0, disc.top)
            show(A0, false, false)
            const s = shardsOf(k - 1)
            const tb = marks[k].at + 0.03
            const nx = marks[k + 1]
            const fade = nx ? 1 - K.smooth(K.seg(t, nx.at, nx.at + 0.4)) : 1
            s.group.visible = fade > 0.01
            s.set(t - tb, fade, spinAt(tb, k - 1))
          }
        } else if (via === 'flip') {
          mount(props[a], disc.top)
          mount(props[k], disc.bot)
          disc.faces(slots[a], slots[k])
          const ang = dir * Math.PI * K.easeInOut(p)
          if (axis === 'x') disc.pivot.rotation.x = ang
          else disc.pivot.rotation.z = -ang
          const b = 0.02 * K.bump(p)
          if (axis === 'x') fxOut.blurY = b
          else fxOut.blurX = b
        } else if (via === 'spin') {
          disc.pivot.rotation.y = yawF(p)
          mount(props[p < pSwap ? a : k], disc.top)
          disc.faces(p < pSwap ? slots[a] : slots[k])
          fxOut.blurX = 0.028 * (1 - Math.cos(Math.PI * 2 * p)) * 0.5
          fxOut.flash = 0.32 * Math.exp(-(((p - pSwap) / 0.035) ** 2))
        } else if (via === 'screen') {
          mount(props[a], frontM)
          mount(props[k], backM)
          screen.userData.set(slots[a], slots[k])
          disc.faces(slots[a])
          disc.pivot.rotation.y = Math.PI * K.easeInOut(p)
        } else if (via === 'lift') {
          let y
          if (p < 0.42) y = -D * K.easeIn(p / 0.42)
          else if (p < 0.52) y = -D
          else {
            const q = (p - 0.52) / 0.48
            y = -D * (1 - K.easeOut(q)) + 0.025 * Math.sin(Math.PI * K.seg(q, 0.82, 1))
          }
          disc.pivot.position.y = disc.base.y + y
          const showK = p < 0.47 ? a : k
          mount(props[showK], disc.top)
          disc.faces(slots[showK])
        } else if (via === 'blackout') {
          let fill = 1
          let sp = 1
          if (p < 0.12) fill = sp = 1 - (p / 0.12) * 0.995
          else if (p < 0.55) fill = sp = 0.005
          else {
            sp = p < 0.57 ? 1 : p < 0.6 ? 0.15 : 1
            fill = 0.005 + 0.995 * K.smooth(K.seg(p, 0.68, 0.9))
          }
          LV.fill = fill
          LV.spot = sp
          LV.env = fill
          const showK = p < 0.4 ? a : k
          mount(props[showK], disc.top)
          disc.faces(slots[showK])
        } else if (via === 'smoke' || (via === 'shatter' && !isVase(a) && !isVase(k))) {
          const showK = p < 0.42 ? a : k
          mount(props[showK], disc.top)
          disc.faces(slots[showK])
          smoke.set(t - m.at, dur)
        } else if (via === 'scan') {
          const topY = Math.max(props[a].h, props[k].h) * 1.04 + 0.15
          const y = K.lerp(topY, -0.03, K.easeInOut(p))
          mount(props[a], disc.top)
          mount(props[k], disc.top)
          setScan(a, 'below', y)
          setScan(k, 'above', y)
          disc.faces(p > 0.93 ? slots[k] : slots[a])
          ring.position.y = y
          glow.position.y = y
          const op = K.smooth(K.seg(p, 0, 0.08)) * (1 - K.smooth(K.seg(p, 0.92, 1)))
          ring.material.opacity = op
          glow.material.opacity = op
        } else if (via === 'shatter') {
          // 碎瓷：这一件瓷器碎成一地、人在白光里消失 → 下一件的碎片从地上飞回去拼好，拼好那一下白光，下一个人出现
          const A0 = props[a]
          const B0 = props[k]
          const tb = m.at + 0.03
          const tj = m.at + dur * 0.85
          mount(A0, disc.top)
          mount(B0, disc.top)
          if (isVase(a)) {
            const s = shardsOf(a)
            s.group.visible = t >= tb
            s.set(t - tb, 1 - K.smooth(K.seg(t, tj, m.end + 0.3)), spinAt(tb, a))
          }
          show(A0, t < tb + (isVase(a) ? 0 : 0.03), t < tb + 0.03)
          if (isVase(k)) {
            const s = shardsOf(k)
            s.group.visible = t < tj
            s.set(tj - t, 1, spinAt(tj, k))
          }
          // 下一件（不管是拼回来的瓶子还是金属）和人都在第二下白光（tj）出现：碎片在空中飞的时候它还不在，免得碎片穿过它
          show(B0, t >= tj, t >= tj)
          disc.faces(t < tj ? slots[a] : slots[k])
          fxOut.flash = 0.6 * Math.exp(-(((t - tb - 0.02) / 0.07) ** 2)) + 0.5 * Math.exp(-(((t - tj) / 0.07) ** 2))
        }
        props.forEach((pr, i) => idle(pr, t, i))
        personLevel()
        if (smoke && !(inAct && k > 0)) smoke.set(-1, 1)
        if (ring && !(inAct && k > 0)) {
          ring.material.opacity = 0
          glow.material.opacity = 0
        }
        // 标签
        const cap = inAct && k > 0 ? -1 : k
        if (cap >= 0) showCaption(cap, k === 0 ? K.smooth(K.seg(t, setupB.end * 0.6, setupB.end + 0.3)) * (marks[1] ? 1 - K.smooth(K.seg(t, marks[1].at - 0.25, marks[1].at)) : 1) : capAlpha(k, t))
        if (heroBeam) heroBeam.set(0.13 * LV.spot)
      },
      cam(t) {
        const { k, inAct, p } = locate(t)
        const fa = frames[inAct && k > 0 ? k - 1 : k]
        const fb = frames[k]
        const e = inAct && k > 0 ? K.easeInOut(p) : 1
        const push = K.lerp(1.04, 0.97, K.smooth(K.seg(t, 0, total)))
        const f = { cy: K.lerp(fa.cy, fb.cy, e), vh: K.lerp(fa.vh, fb.vh, e), minW: K.lerp(fa.minW, fb.minW, e) }
        return viewF(0, f, push)
      }
    }
  }

  /** 一排：所有的一对排成一排，镜头逐个平移（甩镜 / 先全景 / 追光 / 走到就翻 / 依次升台 / 元素牌 / 平移变装） */
  function dirRow() {
    const n = slots.length
    const frames = slots.map((s, k) => (cfg.tiles && s.kind === 'item' && s.itemKind !== 'vase' ? { cy: 0.78, vh: 2.2, minW: Math.max(MINW, 2 * props[k].foot + 0.5) } : frameOf(k)))
    const fw = Math.max(...frames.map((f) => Math.max(f.vh * A, f.minW)))
    // 间距：一对挨一对放得下，而且停在一对上时左右邻居只露半个
    let sp = Math.max(2 * maxFoot + 0.6, fw * 0.62)
    const xs = slots.map((s, k) => (k - (n - 1) / 2) * sp)
    const reveal = String(cfg.reveal || 'none')
    const D = maxH + 0.4
    // 走到就翻：每个圆台都得比翻起来的那一对扫过的球大（各按各的那一对），台和台之间也得隔开；
    // 镜头停在哪个台前面，就得在那个球外面（不然翻起来的台面扫到镜头上）
    const flipRow = reveal === 'flip'
    const R0 = Math.min(maxFoot + 0.1, sp / 2 - 0.08)
    const Rs = props.map((p) => (flipRow ? p.reach + 0.1 : R0))
    const R = Math.max(...Rs)
    if (flipRow) {
      for (let k = 0; k + 1 < n; k += 1) sp = Math.max(sp, Rs[k] + Rs[k + 1] + 0.2)
      for (let k = 0; k < n; k += 1) xs[k] = (k - (n - 1) / 2) * sp
      frames.forEach((f, k) => {
        f.vh = Math.max(f.vh, 2 * T15 * (Rs[k] + 0.45))
      })
    }
    const ds = xs.map((x, k) => makeDisc(x, 0, Rs[k], { depth: reveal === 'rise' ? D + 0.6 : flipRow ? props[k].reach + 0.35 : 2.4 }))
    const lights = xs.map((x) => poolLight(x, 0, 0.6, { intensity: SPOT_I * (cfg.light === 'follow' ? 1.25 : 0.7), angle: K.clamp(Math.atan((maxFoot + 0.7) / 5.6), 0.3, 0.6) }))
    const beams = beamOn ? lights.map((l) => makeBeam(l.light)) : []
    if (cfg.tiles) {
      xs.forEach((x, k) => {
        const s = slots[k]
        if (s.kind !== 'item') return
        const tw = portrait ? 0.62 : 0.7
        const th = tw * (880 / 720)
        const y0 = Math.max(0.5, props[k].h * 0.75)
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(tw, th, 0.04), [0, 1, 2, 3].map(() => new THREE.MeshStandardMaterial({ color: '#d9d4ca', roughness: 0.6 })).concat([new THREE.MeshStandardMaterial({ map: IT.tileTexture(s), roughness: 0.55 }), new THREE.MeshStandardMaterial({ color: '#d9d4ca', roughness: 0.6 })]))
        mesh.position.set(x, y0 + th / 2, -1.05)
        mesh.castShadow = true
        mesh.receiveShadow = true
        scene.add(mesh)
        // 两根细杆撑着
        for (const dx of [-tw * 0.32, tw * 0.32]) {
          const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, y0, 10), new THREE.MeshStandardMaterial({ color: '#888b90', metalness: 1, roughness: 0.3 }))
          rod.position.set(x + dx, y0 / 2, -1.05)
          scene.add(rod)
        }
      })
    }
    // 平移变装：人不放在台上，站在画面正中跟着镜头走，经过每件瓷器换成配它的那一套造型
    const walkers = walk ? slots.map((s) => (s.kind === 'item' && s.person !== undefined ? IT.makePerson(personMedia(s.person)) : null)) : []
    const zWalk = Math.max(...props.map((p) => (p.item ? p.item.depth ?? p.item.w : 0.3))) + 0.32
    for (const w of walkers) if (w) scene.add(w.group)
    const wideMinW = (n - 1) * sp + 2 * Math.max(maxFoot, R) + 0.8
    const fTall = frames.reduce((a, b) => (b.vh > a.vh ? b : a), frames[0])
    const wide = { cy: fTall.cy, vh: fTall.vh, minW: wideMinW }
    const whip = cfg.cam === 'whip'
    const lineup = cfg.cam === 'lineup'
    const pull = cfg.finale === 'pull'
    const revealK = (k, t) => K.seg(t, marks[k].end + 0.05, marks[k].end + 0.75)
    function camAt(t) {
      const { k, inAct, p } = locate(t)
      const vf = (i) => viewF(xs[i], frames[i])
      const vw = viewF(0, wide)
      let v
      if (lineup && t < marks[0].at) v = vw
      else if (inAct) {
        const e = whip ? K.easeInOut5(p) : K.easeInOut(p)
        v = lerpView(k > 0 ? vf(k - 1) : lineup ? vw : vf(0), vf(k), e)
      } else v = vf(k)
      if (pull && t > finB.at) v = lerpView(vf(n - 1), vw, K.easeInOut(K.seg(t, finB.at, finB.at + (finB.end - finB.at) * 0.7)))
      // 停住的时候轻轻往前推一点（保持平视）
      if (!inAct) {
        const q = K.seg(t, marks[k].end, marks[k].hold)
        v.pos.lerp(v.look, 0.025 * q)
      }
      return v
    }
    return {
      update(t) {
        const { k, inAct, p } = locate(t)
        for (let i = 0; i < n; i += 1) {
          const d = ds[i]
          d.reset()
          const pr = props[i]
          if (reveal === 'flip') {
            // 走到就翻：台面先是空的，背面的一对翻上来
            const q = K.easeInOut(revealK(i, t))
            if (t >= marks[i].end + 0.75) {
              mount(pr, d.top)
              d.faces(slots[i])
            } else {
              mount(pr, d.bot)
              d.faces(null, slots[i])
              d.pivot.rotation.x = Math.PI * q
            }
          } else if (reveal === 'rise') {
            const q = revealK(i, t)
            d.pivot.position.y = d.base.y - D * (1 - K.easeOut(q)) + 0.02 * Math.sin(Math.PI * K.seg(q, 0.8, 1))
            mount(pr, d.top)
            d.faces(slots[i])
          } else {
            mount(pr, d.top)
            d.faces(slots[i])
          }
          idle(pr, t, i)
          // 灯
          let lv = 1
          if (cfg.light === 'follow') {
            const m = marks[i]
            const nx = marks[i + 1]
            lv = K.smooth(K.seg(t, m.end - 0.2, m.end + 0.15)) * (nx ? 1 - K.smooth(K.seg(t, nx.at + 0.1, nx.at + 0.45)) : 1)
            lv = Math.max(lv, K.smooth(K.seg(t, finB.at + 0.2, finB.at + 0.9)))
          }
          lights[i].light.intensity = lights[i].base * lv
          if (beams[i]) beams[i].set(0.12 * lv)
          pr.setLevel(cfg.light === 'follow' ? 0.3 + 0.7 * lv : 1)
        }
        if (cfg.light === 'follow') LV.fill = 0.6
        // 主聚光（带阴影）跟着镜头走
        const v = camAt(t)
        const cx = v.look.x
        spot.position.set(cx, 6.2, 2.6)
        spot.target.position.set(cx, 0.6, 0)
        if (whip && inAct) fxOut.blurX = 0.05 * K.bump(p)
        // 平移变装：人跟着镜头，过到一半（甩得最快、白光一闪）换下一套
        if (walk) {
          const cur = inAct && k > 0 ? (p < 0.5 ? k - 1 : k) : k
          walkers.forEach((w, i) => {
            if (!w) return
            w.group.visible = i === cur && !(pull && t > finB.at)
            w.group.position.set(cx, 0, zWalk)
            w.setLevel(Math.max(LV.fill, 0.8))
          })
          if (inAct && k > 0) {
            fxOut.blurX = Math.max(fxOut.blurX || 0, 0.035 * K.bump(p))
            fxOut.flash = 0.3 * Math.exp(-(((p - 0.5) / 0.05) ** 2))
          }
        }
        // 标签
        for (let i = 0; i < n; i += 1) showCaption(i, capAlpha(i, t) * (pull && t > finB.at ? 1 - K.smooth(K.seg(t, finB.at, finB.at + 0.4)) : 1))
      },
      cam: camAt
    }
  }

  /** 弧形：一对对排成一道弧围着镜头，镜头原地转过去（平视） */
  function dirArc() {
    const n = slots.length
    const frames = slots.map((s, k) => frameOf(k))
    const fBig = frames.reduce((a, b) => (b.vh > a.vh ? b : a), frames[0])
    const f0 = viewF(0, fBig)
    const Rc = f0.pos.z
    const camY = fBig.cy
    const sp = Math.max(2 * maxFoot + 0.6, Math.max(fBig.vh * A, fBig.minW) * 0.6)
    const dphi = 2 * Math.asin(Math.min(0.95, sp / (2 * Rc)))
    const phis = slots.map((s, k) => (k - (n - 1) / 2) * dphi)
    const pos = phis.map((ph) => new THREE.Vector3(Rc * Math.sin(ph), 0, Rc * (1 - Math.cos(ph))))
    const R = maxFoot + 0.1
    pos.forEach((p, k) => {
      makeDisc(p.x, p.z, R)
      poolLight(p.x, p.z, 0.6, { intensity: SPOT_I * 0.75, dz: 2.2 * Math.cos(phis[k]) })
    })
    // 拉远：所有圆台都进画面要退多远（还是平视）
    const tanH = T15 * A * 0.85
    let zBack = Rc
    for (const p of pos) zBack = Math.max(zBack, p.z + (Math.abs(p.x) + R + 0.3) / tanH)
    function camAt(t) {
      const { k, inAct, p } = locate(t)
      const ph = inAct && k > 0 ? K.lerp(phis[k - 1], phis[k], K.easeInOut(p)) : phis[k]
      const look = new THREE.Vector3(Rc * Math.sin(ph), camY, Rc - Rc * Math.cos(ph))
      let v = { pos: new THREE.Vector3(0, camY, Rc), look }
      if (cfg.finale === 'pull' && t > finB.at) {
        const q = K.easeInOut(K.seg(t, finB.at, finB.at + (finB.end - finB.at) * 0.7))
        v = lerpView(v, { pos: new THREE.Vector3(0, camY, zBack), look: new THREE.Vector3(0, camY, Rc * 0.3) }, q)
      }
      return v
    }
    return {
      update(t) {
        discs.forEach((d, i) => {
          d.reset()
          mount(props[i], d.top)
          d.faces(slots[i])
          // 整对朝着弧心（镜头）
          idle(props[i], t, i, -phis[i])
        })
        personLevel()
        const v = camAt(t)
        spot.position.set(v.look.x, 6.2, v.look.z + 2.6)
        spot.target.position.set(v.look.x, 0.6, v.look.z)
        for (let i = 0; i < n; i += 1) showCaption(i, capAlpha(i, t) * (t > finB.at && cfg.finale === 'pull' ? 1 - K.smooth(K.seg(t, finB.at, finB.at + 0.4)) : 1))
      },
      cam: camAt
    }
  }

  /** 走马灯：大转台（和地面齐平）边上一圈小圆台各站一对，一格格转到正前方（平视） */
  function dirCarousel() {
    const n = slots.length
    const Rb = portrait ? 1.9 : 2.5
    const rr = Rb * 0.66
    const Rs = Math.min(0.62, rr * Math.sin(Math.PI / n) * 0.88)
    const big = makeDisc(0, 0, Rb, { depth: 0.5 })
    big.faces({ disc: '#3d2a1f', line: '#c9a14a' })
    const scale = Math.min(0.9, (Rs - 0.04) / maxFoot)
    const beta = slots.map((s, k) => (k / n) * Math.PI * 2)
    const holders = slots.map((s, k) => {
      const mat = new THREE.MeshStandardMaterial({ map: IT.discTexture(s.disc, s.line), roughness: 0.42 })
      const g = new THREE.Group()
      g.position.set(rr * Math.sin(beta[k]), 0.002, rr * Math.cos(beta[k]))
      const m = new THREE.Mesh(new THREE.CylinderGeometry(Rs, Rs, 0.006, 96), [new THREE.MeshStandardMaterial({ color: '#111' }), mat, mat])
      m.receiveShadow = true
      g.add(m)
      const it = new THREE.Group()
      it.position.y = 0.003
      it.scale.setScalar(scale)
      g.add(it)
      big.top.add(g)
      return it
    })
    props.forEach((p, k) => mount(p, holders[k]))
    spot.position.set(0, 6.2, rr + 2.6)
    spot.target.position.set(0, 0.6, rr)
    const fr = { cy: (maxH * scale + 0.3) / 2, vh: maxH * scale + 0.9, minW: 2 * Rb + 0.6 }
    const base = viewF(0, fr)
    // 平视：镜头和取景中心一样高，对着转台中心
    const camPos = new THREE.Vector3(0, fr.cy, base.pos.z + rr * 0.4)
    const look = new THREE.Vector3(0, fr.cy, rr * 0.4)
    const alpha = (t) => {
      const { k, inAct, p } = locate(t)
      const step = (Math.PI * 2) / n
      return inAct && k > 0 ? -K.lerp(k - 1, k, K.easeInOut(p)) * step : -k * step
    }
    return {
      update(t) {
        big.reset()
        const al = alpha(t)
        big.pivot.rotation.y = al
        // 每一对反着转回来，人一直正对镜头
        props.forEach((p, k) => idle(p, t, k, -al))
        personLevel()
        for (let i = 0; i < n; i += 1) showCaption(i, capAlpha(i, t))
        if (heroBeam) heroBeam.set(0.12)
      },
      cam(t) {
        const push = K.lerp(1.0, 0.95, K.smooth(K.seg(t, 0, total)))
        return { pos: camPos.clone().sub(look).multiplyScalar(push).add(look), look: look.clone() }
      }
    }
  }

  /** 多宝格：红木格子，每格一个小转台站一对（按比例缩小），镜头一格格移过去（平视） */
  function dirGrid() {
    const n = slots.length
    const cols = n <= 4 ? 2 : n <= 6 ? 3 : n <= 8 ? 4 : 3
    const rows = Math.ceil(n / cols)
    const cw = 1.35
    const ch = 1.62
    const depth = 0.9
    const t0 = 0.08
    const plinth = 0.3
    const Wc = cols * cw + t0
    const Hc = plinth + rows * ch + t0
    const wood = K.surfaceMaterial('walnut', seed, { uvScale: 1 })
    const back = new THREE.MeshStandardMaterial({ color: '#2c1810', roughness: 0.55 })
    const cab = new THREE.Group()
    scene.add(cab)
    const box = (w, h, d, x, y, z, mat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
      m.position.set(x, y, z)
      m.castShadow = true
      m.receiveShadow = true
      cab.add(m)
    }
    box(Wc + 0.12, plinth, depth + 0.1, 0, plinth / 2, 0, wood)
    for (let r = 0; r <= rows; r += 1) box(Wc, t0, depth, 0, plinth + r * ch, 0, wood)
    for (let c = 0; c <= cols; c += 1) box(t0, rows * ch, depth, -Wc / 2 + t0 / 2 + c * cw, plinth + (rows * ch) / 2, 0, wood)
    box(Wc, rows * ch, 0.03, 0, plinth + (rows * ch) / 2, -depth / 2 + 0.015, back)
    const cells = slots.map((s, k) => {
      const col = k % cols
      const row = Math.floor(k / cols)
      return { cx: (col - (cols - 1) / 2) * cw, yf: plinth + (rows - 1 - row) * ch + t0 / 2 }
    })
    const Rs = Math.min(0.5, (cw - t0) * 0.38)
    cells.forEach((c, k) => {
      const mat = new THREE.MeshStandardMaterial({ map: IT.discTexture(slots[k].disc, slots[k].line), roughness: 0.42 })
      const pivot = new THREE.Group()
      pivot.position.set(c.cx, c.yf, 0.06)
      const m = new THREE.Mesh(new THREE.CylinderGeometry(Rs, Rs, 0.02, 96), [new THREE.MeshStandardMaterial({ color: '#141414' }), mat, mat])
      m.position.y = 0.01
      m.receiveShadow = true
      pivot.add(m)
      const it = new THREE.Group()
      it.position.y = 0.02
      const p = props[k]
      it.scale.setScalar(Math.min(1, (ch - t0 - 0.22) / p.h, (Rs - 0.02) / Math.max(0.05, p.foot || p.w)))
      pivot.add(it)
      cab.add(pivot)
      mount(p, it)
      poolLight(c.cx, 0.12, c.yf, { y: c.yf + ch - t0 - 0.06, dz: 0.4, angle: 0.95, penumbra: 0.85, intensity: 1.6 })
    })
    const frames = cells.map((c) => ({ x: c.cx, f: { cy: c.yf + ch * 0.46, vh: ch * 1.22, minW: cw * 1.25 } }))
    const wideV = viewF(0, { cy: Hc / 2, vh: Hc * 1.12 + 0.3, minW: Wc * 1.1 })
    const vf = (i) => viewF(frames[i].x, frames[i].f)
    function camAt(t) {
      const { k, inAct, p } = locate(t)
      let v
      if (t < marks[0].at) v = wideV
      else if (inAct) v = lerpView(k > 0 ? vf(k - 1) : wideV, vf(k), K.easeInOut(p))
      else v = vf(k)
      if (cfg.finale === 'pull' && t > finB.at) v = lerpView(vf(n - 1), wideV, K.easeInOut(K.seg(t, finB.at, finB.at + (finB.end - finB.at) * 0.7)))
      return v
    }
    return {
      update(t) {
        props.forEach((p, k) => idle(p, t, k))
        personLevel()
        const v = camAt(t)
        spot.position.set(v.look.x, v.look.y + 3.2, 3.4)
        spot.target.position.set(v.look.x, v.look.y - 0.3, 0)
        for (let i = 0; i < n; i += 1) showCaption(i, capAlpha(i, t) * (cfg.finale === 'pull' && t > finB.at ? 1 - K.smooth(K.seg(t, finB.at, finB.at + 0.4)) : 1))
      },
      cam: camAt
    }
  }

  /** 单件：转台独展 / 升台亮相 / 细节巡游 / 元宝金光 / 有毒警示（给了人就站在正前方） */
  function dirSolo() {
    const prop = props[0]
    const D = prop.h + 0.4
    const disc = makeDisc(0, 0, (prop.foot || 0.7) + 0.12, { depth: D + 0.6 })
    const rise = cfg.enter === 'rise'
    const glints = cfg.sparkle && prop.item ? makeGlints(prop.item) : null
    const fr = frameOf(0)
    const m0 = marks[0]
    const bodyDur = Math.max(1, m0.hold - m0.at)
    const red = new THREE.Color('#ff3b2f')
    const white = spotColor.clone()
    let warn = null
    if (cfg.hazard) {
      warn = new THREE.PointLight('#ff2a1a', 0, 6, 1.5)
      warn.position.set(0, 1.4, -1.2)
      scene.add(warn)
    }
    const itemH = prop.itemH || prop.h
    const isVase = prop.item && prop.item.kind === 'vase'
    return {
      update(t) {
        disc.reset()
        mount(prop, disc.top)
        disc.faces(slots[0])
        if (rise) {
          const su = setupB.end
          const q = K.seg(t, su * 0.32, su)
          disc.pivot.position.y = disc.base.y - D * (1 - K.easeOut(q)) + 0.02 * Math.sin(Math.PI * K.seg(q, 0.85, 1))
          const on = K.seg(t, su * 0.05, su * 0.2)
          LV.spot = on < 1 ? (on > 0.5 && on < 0.65 ? 0.2 : on) : 1
          LV.fill = 0.15 + 0.85 * K.smooth(K.seg(t, su * 0.55, su * 1.1))
          LV.env = LV.fill
        }
        const rate = (Math.PI * 2) / Math.max(6, bodyDur)
        // 有毒警示：只左右摆一点，刻着「有毒」的正面一直朝着镜头；其余：东西自己转一整圈（人不转）
        if (cfg.hazard) prop.group.rotation.y = spinOn ? 0.38 * Math.sin(t * 0.9) : 0
        else if (prop.spinGroup) prop.spinGroup.rotation.y = spinOn ? Math.max(0, t - m0.at * 0.5) * rate : 0
        personLevel()
        if (glints) glints.set(t, K.smooth(K.seg(t, setupB.end * 0.6, setupB.end + 0.4)))
        if (cfg.hazard) {
          const pulse = 0.5 + 0.5 * Math.sin(t * 5.5)
          spot.color.copy(white).lerp(red, 0.55 * pulse * K.smooth(K.seg(t, setupB.end, setupB.end + 0.3)))
          warn.intensity = 6 * pulse * K.smooth(K.seg(t, setupB.end, setupB.end + 0.3))
        }
        showCaption(0, K.smooth(K.seg(t, setupB.end + 0.2, setupB.end + 0.6)))
        if (heroBeam) heroBeam.set(0.14 * LV.spot)
      },
      cam(t) {
        if (cfg.cam === 'detail') {
          // 细节巡游：平视贴近，从瓶口的纹饰沿瓶身往下，再拉远看全身
          const q = K.seg(t, m0.at, m0.hold)
          const vhC = isVase ? Math.max(0.6, itemH * 0.34) : 0.7
          const yTop = isVase ? itemH * 0.86 : itemH * 0.62
          const yBot = isVase ? itemH * 0.16 : itemH * 0.38
          const close = view(0.04 * Math.sin(t * 0.6), 0, K.lerp(yTop, yBot, K.easeInOut(K.seg(q, 0, 0.62))), vhC, { minW: 0.3 })
          return lerpView(close, viewF(0, fr), K.easeInOut(K.seg(q, 0.62, 1)))
        }
        const push = K.lerp(1.08, 0.94, K.smooth(K.seg(t, setupB.end * 0.5, bodyB.end)))
        return viewF(0, fr, push)
      }
    }
  }

  /** 几个台同时摆着：对瓶（两边一对比人高的瓶子 + 中间人）/ 对比（灯轮流打）/ 阵列（一盏盏点亮） */
  function dirSet() {
    const n = slots.length
    const kind = String(cfg.set || 'lineup')
    const want = Math.max(kind === 'pair' ? 1.62 : 1.3, 2 * maxFoot + 0.3)
    const avail = portrait ? 3.6 : 6.6
    const sc = Math.min(1, avail / (n * want))
    const sp = want * sc
    const R = (maxFoot + 0.08) * sc
    const xs = slots.map((s, k) => (k - (n - 1) / 2) * sp)
    const D = maxH * sc + 0.4
    const ds = xs.map((x) => makeDisc(x, 0, R, { depth: kind === 'pair' ? D + 0.6 : 2.4 }))
    const holders = ds.map((d) => {
      const g = new THREE.Group()
      g.scale.setScalar(sc)
      d.top.add(g)
      return g
    })
    props.forEach((p, k) => mount(p, holders[k]))
    const lights = xs.map((x) => poolLight(x, 0, 0.6, { intensity: SPOT_I * 1.05 }))
    const beams = beamOn ? lights.map((l) => makeBeam(l.light)) : []
    const hmax = maxH * sc
    const fr = { cy: hmax / 2, vh: hmax + 0.64, minW: (n - 1) * sp + 2 * R + 0.5 }
    return {
      update(t) {
        const su = setupB.end
        for (let i = 0; i < n; i += 1) {
          const d = ds[i]
          d.reset()
          d.faces(slots[i])
          if (kind === 'pair') {
            const q = K.seg(t, su * (0.12 + i * 0.12), su * (0.62 + i * 0.12))
            d.pivot.position.y = d.base.y - D * (1 - K.easeOut(q))
          }
          // 对瓶：右边那只转过来（左右对称），反着转
          const mirror = kind === 'pair' && i === n - 1
          idle(props[i], t, mirror ? 0 : i, mirror ? Math.PI : 0, mirror ? -1 : 1)
          const m = marks[i]
          let lv = K.smooth(K.seg(t, m.at, m.at + 0.18))
          if (kind === 'duo') {
            // 对比：灯打到另一边时这边暗下去
            const other = marks.find((mm, j) => j !== i && t >= mm.at && mm.at > m.at)
            if (other) lv = Math.min(lv, 1 - 0.75 * K.smooth(K.seg(t, other.at, other.at + 0.2)))
          }
          lv = Math.max(lv, K.smooth(K.seg(t, finB.at, finB.at + 0.3)))
          lights[i].light.intensity = lights[i].base * lv
          if (beams[i]) beams[i].set(0.12 * lv)
          props[i].setLevel(0.35 + 0.65 * lv)
          showCaption(i, K.smooth(K.seg(t, m.at + 0.2, m.at + 0.5)) * (1 - K.smooth(K.seg(t, finB.at, finB.at + 0.3))) * (kind === 'duo' ? lv : 1))
        }
      },
      cam(t) {
        const push = K.lerp(1.05, 0.97, K.smooth(K.seg(t, 0, total)))
        return viewF(0, fr, push)
      }
    }
  }

  /** 元宝雨：小元宝哗哗落一地，最后一个大元宝砸在圆台正中 */
  function dirRain() {
    const hero = props[0]
    const R = (hero.foot || 0.9) + 0.1
    const disc = makeDisc(0, 0, R)
    const m = marks[0]
    const dur = Math.max(1, m.hold - m.at)
    const tLand = m.at + dur * 0.783
    const yH = 3.6
    const G = 13
    const tFall = Math.sqrt((2 * yH) / G)
    const N = portrait ? 20 : 32
    const r = K.rng(seed + 4242)
    const rings = portrait ? [[R + 0.25, 5], [R + 0.7, 7], [R + 1.15, 8]] : [[R + 0.25, 6], [R + 0.75, 8], [R + 1.3, 9], [R + 1.85, 9]]
    const spots = []
    for (const [rad, cnt] of rings) for (let i = 0; i < cnt; i += 1) spots.push([rad + (r() - 0.5) * 0.2, (i / cnt) * Math.PI * 2 + r() * 0.5])
    const pieces = []
    for (let i = 0; i < Math.min(N, spots.length); i += 1) {
      const s = slots[i % slots.length]
      const pr = IT.makeYuanbao(s.itemKind === 'yuanbao' ? s : { ...s, id: i % 2 ? 'silver' : 'gold' }, seed + 7, 0.3, true, metal)
      const [rad, ang] = spots[i]
      const x = Math.sin(ang) * rad
      let z = Math.cos(ang) * rad * 0.85
      if (z < zWall + 1.4) z = zWall + 1.4
      scene.add(pr.group)
      pieces.push({ pr, x, z, t0: m.at + (i / N) * dur * 0.58 + r() * 0.12, y0: 3 + r() * 1.4, yaw: r() * Math.PI * 2, tumble: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), w: 5 + r() * 8 })
    }
    const q = new THREE.Quaternion()
    const qRest = new THREE.Quaternion()
    const yAxis = new THREE.Vector3(0, 1, 0)
    const fr = { cy: 0.75, vh: 2.4, minW: 2 * (R + 1.4) }
    return {
      update(t) {
        disc.reset()
        disc.faces(slots[0])
        for (const p of pieces) {
          const tf = Math.sqrt((2 * p.y0) / G)
          const T = t - p.t0
          if (T < 0) {
            p.pr.group.visible = false
            continue
          }
          p.pr.group.visible = true
          qRest.setFromAxisAngle(yAxis, p.yaw)
          let y
          if (T < tf) {
            y = p.y0 - 0.5 * G * T * T
            q.setFromAxisAngle(p.tumble, p.w * (T - tf)).premultiply(qRest)
          } else {
            const tt = T - tf
            y = 0.1 * Math.abs(Math.sin(tt * 11)) * Math.exp(-tt * 7)
            q.copy(qRest)
          }
          p.pr.group.position.set(p.x, Math.max(0, y), p.z)
          p.pr.group.quaternion.copy(q)
        }
        // 大元宝
        const T = t - (tLand - tFall)
        if (T < 0) mount(hero, null)
        else {
          mount(hero, disc.top)
          const y = T < tFall ? yH - 0.5 * G * T * T : 0.06 * Math.abs(Math.sin((T - tFall) * 10)) * Math.exp(-(T - tFall) * 8)
          hero.group.position.y = Math.max(0, y)
          idle(hero, Math.max(0, t - tLand) * 1.2, 0, 0.3)
        }
        showCaption(0, K.smooth(K.seg(t, tLand + 0.4, tLand + 0.8)))
        if (t > tLand) fxOut.flash = 0.25 * Math.exp(-(((t - tLand - 0.02) / 0.06) ** 2))
      },
      cam(t) {
        const push = K.lerp(1.06, 0.95, K.smooth(K.seg(t, 0, total)))
        const v = viewF(0, fr, push)
        if (t > tLand) {
          const s = 0.03 * Math.exp(-(t - tLand) * 7)
          v.pos.x += s * Math.sin(t * 90)
          v.pos.y += s * Math.cos(t * 77)
          v.look.y += s * Math.cos(t * 77)
        }
        return v
      }
    }
  }

  /** 金砖垒起：一块块落下来垒成 3-2-1 金字塔（正对） */
  function dirStack() {
    const disc = makeDisc(0, 0, 0.82)
    const sb = 0.5
    const bars = marks.map((m, k) => IT.makeIngot(slots[m.slot % slots.length], seed + k * 13, sb, false, metal))
    const hb = bars[0].h * 0.985
    const places = [
      [-0.47, 0],
      [0, 0],
      [0.47, 0],
      [-0.235, 1],
      [0.235, 1],
      [0, 2]
    ]
    bars.forEach((b) => disc.top.add(b.group))
    const fr = { cy: 0.4, vh: 1.7, minW: 2.2 }
    return {
      update(t) {
        disc.reset()
        disc.faces(slots[0])
        bars.forEach((b, k) => {
          const m = marks[k]
          const [x, row] = places[k % places.length]
          const yT = row * hb
          if (t < m.at) {
            b.group.visible = false
            return
          }
          b.group.visible = true
          const q = K.seg(t, m.at, m.end)
          let y = yT + 2.4 * (1 - K.easeIn(q))
          if (q >= 1) y = yT + 0.03 * Math.abs(Math.sin((t - m.end) * 14)) * Math.exp(-(t - m.end) * 10)
          b.group.position.set(x, y, 0)
        })
        const last = marks[marks.length - 1]
        const anyToxic = slots.findIndex((s) => s.toxic)
        if (anyToxic >= 0) showCaption(anyToxic, K.smooth(K.seg(t, last.end + 0.2, last.end + 0.6)))
      },
      cam(t) {
        return viewF(0, fr, K.lerp(1.04, 0.95, K.smooth(K.seg(t, 0, total))))
      }
    }
  }

  const titleRoom = Boolean(plan.title && String(P.title || '').trim()) && !(cfg.finale === 'pull' && ['row', 'arc', 'grid'].includes(seq))
  const DIRECTORS = { swap: dirSwap, row: dirRow, arc: dirArc, carousel: dirCarousel, grid: dirGrid, solo: dirSolo, set: dirSet, rain: dirRain, stack: dirStack }
  // 后墙别挡住最大的那一对（巨型元宝那种）
  zWall = Math.min(zWall, -(maxFoot + 2.2))
  const dir = (DIRECTORS[seq] || dirSwap)()
  // 地面后沿（圆弧开始的地方）要在每个洞后面留 0.35 米：洞不能挖到圆弧上，翻板翻过去也碰不到后墙
  for (const h of holes) zWall = Math.min(zWall, h.z - h.r - 0.35 - 1.4)
  buildRoom()

  function update(t) {
    resetFx()
    LV.fill = 1
    LV.spot = 1
    LV.env = 1
    if (cfg.hazard) spot.color.copy(spotColor)
    dir.update(t)
    applyLights()
    if (seq === 'set' || cfg.light === 'follow') spot.intensity = 0
    const c = dir.cam(t)
    // 有标题：标题出来前镜头往后退一点、取景整体往上抬（还是平视），给画面上方留出放标题的空
    if (titleRoom && t > plan.title.at - 0.7) {
      const k = K.easeInOut(K.seg(t, plan.title.at - 0.7, plan.title.at + 0.3))
      const off = c.pos.clone().sub(c.look)
      const d = off.length()
      const up = d * T15 * 0.34 * k
      c.look.y += up
      c.pos.copy(c.look).add(off.multiplyScalar(1 + 0.3 * k))
    }
    camera.position.copy(c.pos)
    camera.up.set(0, 1, 0)
    camera.lookAt(c.look)
    camera.updateMatrixWorld()
    spot.target.updateMatrixWorld()
    flushCaptions()
    return Object.assign({ vignette: fillBase < 0.5 ? 0.42 : 0.26, grain: 0.012 }, fxOut)
  }
  function dispose() {
    metal.dispose()
    for (const target of targets.splice(0)) target.dispose()
  }
  return { scene, camera, update, dispose, fadeIn: cfg.open !== 'cut' }
}
