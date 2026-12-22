/**
 * MGKit.dicelife3d —— 骰子人生（三维动效 风格13）的导演：把零件摆进一张桌子的场景里，按镜头表拍。
 *
 *   <canvas id="gl"></canvas>
 *   <script type="module">
 *     import { createDiceLife } from 'kb-mg://lib/mg/kit/dicelife/dicelife3d.js'
 *     await createDiceLife({ canvas: '#gl', ...MG.params })
 *   </script>
 *
 * 一条成片分两段，各是一个 MG 场景（同一个场景布局，第一段最后一帧黑屏，第二段从黑屏开机）：
 *   part: 'intro' —— 开场仪式（约 60 秒）：
 *     ① 顶部相机垂直向下：盒盖上的光圈快门门 +「骰子人生」→ 开门 → 相机边降边慢慢转，钻进盒里
 *     ② 轴线相机（看得见老虎机、胶片机）：第一门炮开火；其他炮错开开火，每门开火切到它自己的机位
 *     ③ 顶部 → 槽底特写 → 槽口环绕 → 特写 → 顶部（骰子在弧形槽壁上翻滚，慢动作）
 *     ④ 骰子一颗一颗停下：每颗一个停前特写，拍到点数；顶部相机拍全部点数和总点数
 *     ⑤ 插卡：本次点数卡 + 选择卡（继续 / 取消 —— 取消是点不到的）
 *     ⑥ 相机从顶部移到老虎机正前方：拉杆、转轮、停在本次人生，弹出「恭喜抽中」
 *     ⑦ 相机移到胶片机：观片窗亮起第一张分镜 → 整个画面「老电视关机」
 *   part: 'play' —— 电脑放映：老电脑开机，屏幕上一张张放分镜（跟配音的时间走），
 *     每放完一张，旁边的相片打印机打出这一张，照片从出纸口吐出来、掉到地上（越积越多）。
 *
 * 参数（intro）：
 *   cannons  大炮几门 1–3（= 骰子几颗）
 *   bake     物理烘焙结果（shared/diceLifePhysics.ts 的 dlBakeDice），骰子轨迹只回放它
 *   rows     老虎机转轮的格子 [{ pts, label }]（全部可能的点数和，从小到大）
 *   result   { sum, label }   本次点数和、人生
 *   first    第一张分镜的 asset 名（胶片机观片窗里放的）
 *   title    主题字（默认「骰子人生」）
 * 参数（play）：
 *   shots    [{ t0, t1, img, text? }] 每个分镜什么时候上屏、什么时候下屏、用哪张图（asset 名）
 *   subs     [{ t0, t1, text }] 屏幕下沿的字幕（可选）
 *   printed  之前的分段已经打出、掉在地上的照片张数（分段渲染时接上）
 *   pileImgs 之前那些照片的图（asset 名，可选；不给就画成空白相纸）
 *   power    true = 开头放开机动画（第一段）；false = 直接是亮的（接着上一段）
 *   tail     true = 最后拉远看一眼地上那堆照片
 * 共用：theme、sfx（true = 登记音效）
 */
import * as THREE from 'three'
import { TAU, clamp, c01, lerp, smooth, smoother, easeOut, easeIn, backOut, hash, FONTS, rrect } from './common.js'
import { createGameBox } from './gamebox.js'
import { createCannon } from './cannon.js'
import { createDie } from './dice.js'
import { createSlot } from './slot.js'
import { createProjector } from './projector.js'
import { createComputer } from './computer.js'
import { createPrinter, createPrint } from './printer.js'
import { createDesk } from './desk.js'
import { createPowerPass } from './crt.js'

/** 和 shared/diceLifePhysics.ts 的 DL_PAN / DL_CANNON 一致（物理和画面共用一套尺寸） */
const PAN = { rb: 2.4, rw: 1.6, ringOut: 6.8, die: 0.44, ringH: 0.38 }
/** 和 diceLifePhysics.ts 的 DL_CANNON 一致（有烘焙时用 bake.cannonDef） */
const CANNON_DEF = { L: 2.6, rC: 5.55, yaw: 0.6, pitch: 0.12, plinth: 0.32, plinthW: 2.1, plinthD: 2.3, plinthBack: 0.2 }
const BOX_S = 0.62
const BOX_POS = new THREE.Vector3(-30, 0.93, 14.5)

export async function createDiceLife(opts = {}) {
  const { width: W, height: H, duration: DUR } = MG.config
  const P = H > W * 1.08
  const aspect = W / H
  const part = opts.part === 'play' ? 'play' : 'intro'
  const sfxOn = opts.sfx !== false
  const font = FONTS.serif
  const sans = FONTS.sans
  MG.delay(Promise.all([document.fonts.load(`900 80px ${font}`), document.fonts.load(`900 80px ${sans}`)]).catch(() => null).then(() => document.fonts.ready))
  await document.fonts.ready

  // ── 渲染器 ──
  const canvas = typeof opts.canvas === 'string' ? document.querySelector(opts.canvas) : opts.canvas
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
  renderer.setPixelRatio(1)
  renderer.setSize(W, H, false)
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = 1.0
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#000000')
  const pmrem = new THREE.PMREMGenerator(renderer)
  const envScene = new THREE.Scene()
  envScene.background = new THREE.Color(0x000000)
  const panel = (w, h, x, y, z, k, col = 0xffffff) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide }))
    m.position.set(x, y, z)
    m.lookAt(0, 0, 0)
    envScene.add(m)
  }
  panel(6, 4, -5, 7, 6, 4, 0xfff1e0)
  panel(1.2, 7, 8, 1, 5, 2)
  panel(4, 3, 0, 9, -3, 1.2)
  panel(10, 2, 0, -8, 4, 0.15)
  scene.environment = pmrem.fromScene(envScene, 0.02).texture
  scene.environmentIntensity = 0.55
  const pass = createPowerPass(THREE, renderer, W, H)

  // ── 屋子、桌子 ──
  const desk = createDesk(THREE, {})
  scene.add(desk.group)
  // 屋里的灯：左上一盏暖色主灯（带阴影）+ 右边冷一点的补光 + 很弱的天光
  const key = new THREE.SpotLight('#ffe2c0', 2.4, 0, 0.62, 0.55, 0)
  key.position.set(-40, 70, 60)
  key.target.position.set(-2, 0, 4)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.camera.near = 40
  key.shadow.camera.far = 200
  key.shadow.bias = -0.0002
  key.shadow.normalBias = 0.02
  scene.add(key, key.target)
  const fill = new THREE.DirectionalLight('#b9c8de', 0.35)
  fill.position.set(60, 30, 50)
  scene.add(fill)
  scene.add(new THREE.HemisphereLight('#ffffff', '#1a120c', 0.12))

  // ── 游戏盒 + 里面的东西 ──
  const box = createGameBox(THREE, { pan: PAN, title: opts.title || '骰子人生', box: { ringH: PAN.ringH - 0.06 } })
  box.group.scale.setScalar(BOX_S)
  box.group.position.copy(BOX_POS)
  scene.add(box.group)
  const B = (x, y, z) => box.group.localToWorld(new THREE.Vector3(x, y, z))
  // 盒里的灯：槽正上方一盏聚光（带阴影，只从门洞漏一点出去）、老虎机前一盏暖光、胶片机一盏
  const inLight = (col, I, pos, tgt, angle, shadow) => {
    const l = new THREE.SpotLight(col, I, 0, angle, 0.6, 0)
    l.position.copy(B(...pos))
    l.target.position.copy(B(...tgt))
    if (shadow) {
      l.castShadow = true
      l.shadow.mapSize.set(2048, 2048)
      l.shadow.camera.near = 0.5
      l.shadow.camera.far = 20
      l.shadow.bias = -0.0003
      l.shadow.normalBias = 0.01
    }
    scene.add(l, l.target)
    return l
  }
  const panLight = inLight('#fff0dc', 3.6, [0.8, 10.5, 3.2], [0, 0, 0], 0.55, true)
  const slotLight = inLight('#ffd9b0', 2.2, [0, 11.2, -2.5], [0, 4.5, -11.5], 0.5, false)
  const projLight = inLight('#e4ecff', 2.4, [0, 11.8, -12.5], [0, 8.5, -21.6], 0.6, false)
  void panLight
  void slotLight
  void projLight

  const n = clamp(Math.round(opts.cannons ?? 3), 1, 3)
  const bake = opts.bake && Array.isArray(opts.bake.dice) ? opts.bake : null
  const rows = Array.isArray(opts.rows) && opts.rows.length ? opts.rows : defaultRows(n)
  const result = opts.result || { sum: bake ? bake.dice.reduce((a, d) => a + d.value, 0) : rows[0].pts, label: '' }
  const winRow = Math.max(0, rows.findIndex((r) => r.pts === result.sum))
  const winLabel = result.label || rows[winRow]?.label || ''

  // 大炮：按物理里的位置摆（炮车踩在炮台面上），炮口朝向和仰角也照抄
  const cdef = (bake && bake.cannonDef) || CANNON_DEF
  const cannonPos = bake && Array.isArray(bake.cannons) && bake.cannons.length >= n ? bake.cannons.slice(0, n) : cannonLayout(n)
  const cannons = cannonPos.map((c) => {
    const cn = createCannon(THREE, { len: cdef.L, plinth: { h: cdef.plinth, w: cdef.plinthW, d: cdef.plinthD, back: cdef.plinthBack } })
    cn.group.position.set(c.x, c.y, c.z)
    cn.group.rotation.y = c.heading
    cn.setPitch(c.pitch)
    box.group.add(cn.group)
    return { ...c, cn }
  })
  // 骰子
  const dice = (bake ? bake.dice : []).map((d) => {
    const die = createDie(THREE, { size: PAN.die, faces: d.faces })
    die.mesh.visible = false
    box.group.add(die.mesh)
    return { ...d, die }
  })
  // 老虎机、胶片机
  const slot = createSlot(THREE, { rows, title: opts.slotTitle || '人生转轮' })
  const SLOT_Z = -11.6
  slot.group.position.set(0, PAN.rw, SLOT_Z)
  const slotScale = Math.min(1, 9.6 / slot.size.W, 6.4 / slot.size.H)
  slot.group.scale.setScalar(slotScale)
  box.group.add(slot.group)
  const proj = createProjector(THREE, { riser: 4.7 })
  const PROJ_Z = -21.6
  proj.group.position.set(0, PAN.rw, PROJ_Z)
  box.group.add(proj.group)

  // ── 电脑、打印机 ──
  const pc = createComputer(THREE, { w: 18, h: 15, d: 16 })
  pc.group.position.set(0, 0, 3)
  scene.add(pc.group)
  const printer = createPrinter(THREE, {})
  // 打印机摆在桌沿（托板稍微探出桌边）：照片吐出来就悬在桌外，往下掉时不会擦着桌面穿过去
  const PR_POS = new THREE.Vector3(15.2, 0, 18.6)
  printer.group.position.copy(PR_POS)
  printer.group.rotation.y = -0.12
  scene.add(printer.group)
  scene.updateMatrixWorld(true)

  // ── 图片 ──
  const loader = new THREE.TextureLoader()
  const texCache = new Map()
  const loadTex = (name, maxW = 1280) => {
    if (!name) return null
    if (texCache.has(name)) return texCache.get(name)
    const url = typeof MG.asset === 'function' ? MG.asset(name) : name
    const slotObj = { tex: null, aspect: 4 / 3 }
    texCache.set(name, slotObj)
    MG.delay(
      loader
        .loadAsync(url)
        .then((t) => {
          // 大图缩一下（显存、内存都省）
          const img = t.image
          if (img && img.width > maxW) {
            const cv = document.createElement('canvas')
            cv.width = maxW
            cv.height = Math.round((img.height / img.width) * maxW)
            cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height)
            t.dispose()
            t = new THREE.CanvasTexture(cv)
          }
          t.colorSpace = THREE.SRGBColorSpace
          t.anisotropy = 4
          slotObj.tex = t
          slotObj.aspect = (t.image.width || 4) / (t.image.height || 3)
        })
        .catch(() => MG.warn && MG.warn(`分镜图「${name}」读不出来，用空白相纸代替`))
    )
    return slotObj
  }
  /** 没有图的时候画一张占位图（分镜编号 + 字） */
  const placeholder = (k, text) => {
    const cv = document.createElement('canvas')
    cv.width = 640
    cv.height = 480
    const g = cv.getContext('2d')
    const hue = Math.floor(hash(k * 3.3) * 360)
    const lg = g.createLinearGradient(0, 0, 640, 480)
    lg.addColorStop(0, `hsl(${hue},45%,38%)`)
    lg.addColorStop(1, `hsl(${(hue + 60) % 360},40%,16%)`)
    g.fillStyle = lg
    g.fillRect(0, 0, 640, 480)
    g.fillStyle = 'rgba(255,255,255,0.9)'
    g.font = `900 120px ${sans}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(String(k + 1), 320, 200)
    g.font = `900 34px ${font}`
    g.fillText(String(text || '').slice(0, 16), 320, 340)
    const t = new THREE.CanvasTexture(cv)
    t.colorSpace = THREE.SRGBColorSpace
    return { tex: t, aspect: 4 / 3 }
  }

  // ── UI 层（2D 画布，叠在画面最上面） ──
  const ui = document.createElement('canvas')
  ui.width = W
  ui.height = H
  const ug = ui.getContext('2d')
  const uiTex = new THREE.CanvasTexture(ui)
  uiTex.colorSpace = THREE.SRGBColorSpace
  uiTex.minFilter = THREE.LinearFilter
  uiTex.generateMipmaps = false
  const U = Math.min(W, H) / 1080 // UI 的尺寸单位（按短边 1080 设计）

  const camera = new THREE.PerspectiveCamera(45, aspect, 0.05, 1200)
  const fovFix = (f) => (P ? (2 * Math.atan(Math.tan((f * Math.PI) / 360) / aspect) * 180) / Math.PI : f)

  const api = part === 'intro' ? buildIntro() : buildPlay()
  return { THREE, scene, camera, renderer, ...api }

  // ════════════════════════════════════════════════════════════════════
  // 第一段：开场仪式
  // ════════════════════════════════════════════════════════════════════
  function buildIntro() {
    const firstTex = opts.first ? loadTex(opts.first) : null
    // 镜头表：物理烘焙时按这一把骰子什么时候停排好的（shared/diceLifePhysics.ts 的 dlIntroPlan）；骰子 1 倍速回放，场景时间 = 物理时间 + T0
    const plan = bake && bake.plan && Array.isArray(bake.plan.shots) ? bake.plan : fallbackPlan(n)
    const T0 = plan.T0
    const fireScene = plan.fire.slice(0, n)
    const byName = (name) => plan.shots.find((s) => s.name === name)
    const shots = []
    const cams = {}

    // ① 顶部：门 → 开门 → 下降，从洞口钻进盒里
    const OPEN0 = 2.2
    const OPEN1 = 4.4
    const LID_Y = 12.4
    cams.door = (u, k) => {
      // 高度：先在门上方慢慢推近 → 开门后往下降 → 快到洞口时放慢（看得清洞口的铜边从画面四周掠过去）→ 钻进盒里停在槽口上方
      const y = hermite(k, [
        [0, 27, -0.25],
        [3.7, 25.2, -1.1],
        [5.9, LID_Y + 3.6, -4.2],
        [7.0, LID_Y - 0.6, -2.6],
        [9.0, 7.0, 0]
      ])
      const rot = 0.25 + smooth(k / 9) * 1.6
      const fov = lerp(44, 58, smooth((k - 4.5) / 4))
      return top(y, rot, fov)
    }
    // ② 开炮：第一门在轴线镜头里开（画面右边这门炮占得大，后面看得到老虎机、胶片机），其余各切自己的机位
    cams.axis = (u) => {
      const p = B(lerp(-2.6, -2.3, u), lerp(4.7, 4.5, u), lerp(6.4, 6.0, u))
      return { pos: p, look: B(lerp(1.9, 2.2, u), 2.8, -5.0), fov: P ? 66 : 56 }
    }
    for (let k = 1; k < n; k++) cams[`cannon${k}`] = (u) => cannonCam(k, u)
    // ③ 翻滚全景
    cams.top = (u) => top(lerp(8.6, 8.0, u), 2.0 + u * 0.25, 56)
    // 槽底特写：贴着绒布、站在骰子群的对面低低地看，镜头慢慢绕着走
    cams.bottom = (u, k, tt) => {
      const c = diceCentroid(tt)
      const a = 0.9 + u * 0.7
      const cam = new THREE.Vector3(Math.sin(a) * 2.7, 0.5, Math.cos(a) * 2.7)
      return { pos: B(cam.x, cam.y, cam.z), look: B(c.x * 0.8, 0.3, c.z * 0.8), fov: 60 }
    }
    // 环绕：在槽口里面一圈（炮在炮台上，半径 5.55，绕开）
    cams.orbit = (u) => {
      const a = 0.6 + u * 1.9
      return { pos: B(Math.sin(a) * 3.3, 3.1, Math.cos(a) * 3.3), look: B(0, 0.2, 0), fov: 58 }
    }
    cams.close = (u, k, tt) => {
      const c = diceCentroid(tt)
      // 从槽中心那一侧斜上方看骰子群；机位限制在槽口以内
      const out = new THREE.Vector3(c.x, 0, c.z)
      if (out.lengthSq() < 0.04) out.set(0.7, 0, 0.7)
      out.normalize()
      const cam = new THREE.Vector3(c.x, 0, c.z).addScaledVector(out, -lerp(2.0, 1.7, u))
      if (cam.length() > 3.3) cam.setLength(3.3)
      return { pos: B(cam.x, 1.25, cam.z), look: B(c.x, 0.25, c.z), fov: 46 }
    }
    // ④ 停前特写 / 全景 / 卡片：从顶上看
    cams.all = (u) => top(lerp(6.6, 6.1, u), 2.6 + u * 0.15, 58)
    cams.card = (u) => top(lerp(6.1, 5.9, u), 2.75 + u * 0.1, 58)
    // ⑥ 移到老虎机
    // 老虎机：整台放进画面（招牌到底座），镜头略高一点往下看
    const slotH = slot.size.H * slotScale
    const slotFront = SLOT_Z + (slot.size.D / 2) * slotScale
    const slotPose = (u) => {
      const midY = PAN.rw + slotH * 0.52
      // 按真实视角算距离：高和宽都要放得下（竖屏是宽放不下）
      const fv = (fovFix(40) * Math.PI) / 360
      const fh = Math.atan(Math.tan(fv) * aspect)
      const dist = Math.max((slotH * 0.62) / Math.tan(fv), (slot.size.W * slotScale * 0.62) / Math.tan(fh))
      const d = lerp(dist * 1.08, dist * 0.94, u)
      return { pos: B(0, midY + 0.9, slotFront + d), look: B(0, midY, slotFront), fov: 40, up: new THREE.Vector3(0, 1, 0) }
    }
    // 从顶部抬起、转向、落到老虎机正前方（走一条弧线，不穿过炮和机柜）
    cams.toSlot = (u) => {
      const a = top(5.9, 2.85, 58)
      const b = slotPose(0)
      const mid = { pos: B(0, 7.4, 1.5), look: B(0, 2.5, -6), fov: 50, up: new THREE.Vector3(0, 1, 0) }
      return bez(a, mid, b, smoother(u))
    }
    cams.slot = (u) => slotPose(u * 0.4)
    // ⑦ 胶片机
    const projScreen = () => B(0, PAN.rw + proj.size.sy, PROJ_Z + proj.size.BD / 2 + 0.06)
    const projPose = (u) => {
      const s = projScreen()
      // 先看到整台（两个片盘都在画里），再慢慢推到观片窗
      // 竖屏：机位抬高一点、离近一点，免得前面老虎机的招牌闯进画面下沿
      const far = (P ? 9.5 : 8.6) * BOX_S
      const near = (P ? 6.0 : 4.2) * BOX_S
      return { pos: s.clone().add(new THREE.Vector3(0, (P ? 1.4 : 0.1) * BOX_S, lerp(far, near, smoother(u)))), look: s, fov: P ? 40 : 44, up: new THREE.Vector3(0, 1, 0) }
    }
    // 从老虎机前面升起、越过机柜顶、落到胶片机前
    cams.toProj = (u) => {
      const a = slotPose(0.4)
      const b = projPose(0)
      const mid = { pos: B(0, PAN.rw + slotH + 3.2, SLOT_Z + 3), look: B(0, PAN.rw + proj.size.sy, PROJ_Z), fov: 46, up: new THREE.Vector3(0, 1, 0) }
      return bez(a, mid, b, smoother(u))
    }
    cams.proj = (u) => projPose(u)
    cams.off = () => projPose(1)

    for (const s of plan.shots) {
      const name = String(s.name)
      const base = name.replace(/\d+$/, '')
      let cam = cams[name] || cams[base]
      if (base === 'settle') {
        const di = s.die ?? 0
        cam = (u, k, tt) => settleCam(di, u, tt)
      }
      shots.push({ name, t0: s.t0, t1: s.t1, cam: cam || cams.top, die: s.die, at: s.at })
    }
    const allShot = byName('all')
    const cardShot = byName('card')
    const toSlot = byName('toSlot')
    const slotShot = byName('slot')
    const projShot = byName('proj')
    const offShot = byName('off')
    const settleShots = shots.filter((s) => s.die !== undefined)
    const LEVER = slotShot.t0 + 0.4
    const SPIN0 = slotShot.t0 + 0.75
    const SPIN1 = slotShot.t0 + 5.9
    const CONG0 = slotShot.t0 + 6.3
    const OFF0 = offShot.t0 + 0.25
    const OFF1 = OFF0 + 1.15
    const END = plan.end

    // ── 物理时间 τ(t) = t - T0：1 倍速，不拉伸 ──
    const tau = (tt) => tt - T0
    const tauInv = (s) => s + T0
    const knots = [[T0, 0]]

    // ── 骰子回放 ──
    const qa = new THREE.Quaternion()
    const qb = new THREE.Quaternion()
    const diePose = (d, s, outP, outQ) => {
      const f = d.frames
      const nf = f.length / 7
      const x = (s - d.t0) * bake.rate
      if (x < 0) return false
      const i = Math.min(nf - 1, Math.floor(x))
      const j = Math.min(nf - 1, i + 1)
      const w = Math.min(1, x - i)
      outP.set(lerp(f[i * 7], f[j * 7], w), lerp(f[i * 7 + 1], f[j * 7 + 1], w), lerp(f[i * 7 + 2], f[j * 7 + 2], w))
      qa.set(f[i * 7 + 3], f[i * 7 + 4], f[i * 7 + 5], f[i * 7 + 6])
      qb.set(f[j * 7 + 3], f[j * 7 + 4], f[j * 7 + 5], f[j * 7 + 6])
      outQ.slerpQuaternions(qa, qb, w)
      return true
    }
    const tmpP = new THREE.Vector3()
    const tmpQ = new THREE.Quaternion()
    function diceCentroid(tt) {
      const c = new THREE.Vector3()
      let m = 0
      for (const d of dice) if (diePose(d, tau(tt), tmpP, tmpQ)) {
        c.add(tmpP)
        m++
      }
      return m ? c.multiplyScalar(1 / m) : c
    }
    function settleCam(di, u, tt) {
      const d = dice[di]
      const r = new THREE.Vector3(...d.rest)
      // 从槽中心那一侧斜着看这颗骰子（低机位）；镜头盯着它此刻的位置（平滑一下）
      const inward = new THREE.Vector3(-r.x, 0, -r.z)
      if (inward.lengthSq() < 0.01) inward.set(0, 0, 1)
      inward.normalize()
      const side = new THREE.Vector3(inward.z, 0, -inward.x)
      const camL = r.clone().addScaledVector(inward, lerp(1.9, 1.55, u)).addScaledVector(side, 0.5).add(new THREE.Vector3(0, lerp(1.2, 1.05, u), 0))
      const look = new THREE.Vector3()
      let m = 0
      for (const dt of [-0.12, -0.06, 0]) if (diePose(d, tau(tt + dt), tmpP, tmpQ)) {
        look.add(tmpP)
        m++
      }
      if (m) look.multiplyScalar(1 / m)
      else look.copy(r)
      look.lerp(r, 0.4)
      return { pos: B(camL.x, camL.y, camL.z), look: B(look.x, look.y, look.z), fov: 38 }
    }
    /** 炮口前侧机位：站在炮口斜前方、靠槽中心那一侧，回头看整门炮 —— 炮口火光正对镜头，骰子从炮膛里飞出来、从画面一侧掠过 */
    function cannonCam(k, u) {
      const c = cannons[k]
      const hx = Math.sin(c.heading)
      const hz = Math.cos(c.heading)
      const L = cdef.L
      const mx = c.x + hx * L
      const mz = c.z + hz * L
      const my = c.y + 1.35 * 0.2 * L - L * Math.sin(-c.pitch)
      // 两侧里挑离槽中心近的那一侧
      let sx = hz
      let sz = -hx
      if ((mx + sx) ** 2 + (mz + sz) ** 2 > (mx - sx) ** 2 + (mz - sz) ** 2) {
        sx = -sx
        sz = -sz
      }
      if (k % 2 === 0) {
        // 第三门炮：从炮后上方越过炮尾看（过肩镜头）—— 骰子从炮口飞出去、一路落进槽里，前面几颗还在滚
        const p = B(c.x - hx * lerp(1.1, 0.9, u) + sx * 1.5, c.y + lerp(3.0, 2.85, u), c.z - hz * lerp(1.1, 0.9, u) + sz * 1.5)
        return { pos: p, look: B(c.x + hx * 4.6, 0.4, c.z + hz * 4.6), fov: P ? 66 : 54 }
      }
      const fwd = lerp(1.7, 1.45, u)
      const side = lerp(1.9, 1.75, u)
      const p = B(mx + hx * fwd + sx * side, my + lerp(0.75, 0.65, u), mz + hz * fwd + sz * side)
      const look = B(c.x + hx * L * 0.45, c.y + 0.55, c.z + hz * L * 0.45)
      return { pos: p, look, fov: P ? 60 : 50 }
    } function top(y, rot, fov) {
      const up = new THREE.Vector3(Math.sin(rot), 0, -Math.cos(rot))
      // 盒子局部 → 世界：up 方向只受盒子的转动影响（盒子没转），直接用
      return { pos: B(0, y, 0.001), look: B(0, 0, 0), fov, up }
    }

    // ── 声音 ──
    if (sfxOn) {
      MG.sfx('riser', { at: 2.2, gain: -16 })
      MG.sfx('mech', { at: OPEN0 + 0.1, gain: -8 })
      MG.sfx('whoosh', { at: 6.2, gain: -12 })
      fireScene.forEach((f) => MG.sfx('explosion', { at: f, gain: -4 }))
      if (bake) {
        let last = -1
        let cnt = 0
        for (const h of bake.hits) {
          const at = tauInv(h.t)
          if (at - last < 0.09 || cnt > 60 || at > END) continue
          last = at
          cnt++
          MG.sfx(h.kind === 'die' ? 'click' : h.kind === 'cannon' ? 'impact' : 'rattle', { at, gain: clamp(-24 + h.v * 1.2, -24, -8) })
        }
        settleShots.forEach((s) => MG.sfx('click', { at: s.at + 0.05, gain: -10 }))
      }
      MG.sfx('stinger', { at: allShot.t0 + 0.3, gain: -10 })
      MG.sfx('whoosh', { at: cardShot.t0 + 0.35, gain: -10 })
      MG.sfx('click', { at: cardShot.t0 + 3.3, gain: -6 })
      MG.sfx('whoosh', { at: toSlot.t0 + 0.4, gain: -14 })
      MG.sfx('mech', { at: LEVER + 0.05, gain: -6 })
      for (let s = SPIN0; s < SPIN1 - 0.1;) {
        const v = reelSpeed(s)
        MG.sfx('click', { at: s, gain: -20 })
        s += clamp(0.9 / Math.max(0.5, v), 0.06, 0.4)
      }
      MG.sfx('impact', { at: SPIN1, gain: -6 })
      MG.sfx('chip', { at: CONG0, gain: -8 })
      MG.sfx('magic', { at: CONG0 + 0.1, gain: -10 })
      MG.sfx('tape', { at: projShot.t0 + 0.2, gain: -14 })
      MG.sfx('electric', { at: OFF0 + 0.1, gain: -10 })
    }

    // ── 老虎机转轮：位置 = 积分（加速 0.6 秒、匀速、最后 1.6 秒减速 + 回弹） ──
    const LAPS = 4
    const startRow = (winRow + Math.floor(rows.length / 2)) % rows.length
    const totalRows = LAPS * rows.length + ((winRow - startRow + rows.length) % rows.length)
    function reelSpeed(s) {
      const d = SPIN1 - SPIN0
      const x = (s - SPIN0) / d
      return x < 0 || x > 1 ? 0 : x < 0.1 ? x / 0.1 : x > 0.7 ? (1 - x) / 0.3 : 1
    }
    const reelPos = (tt) => {
      if (tt <= SPIN0) return startRow
      const d = SPIN1 - SPIN0
      const x = c01((tt - SPIN0) / d)
      // 速度曲线 v(x)：0→1（0–0.1 线性升）→ 1 → 0（0.7–1 线性降）的积分，归一化到 totalRows
      const area = 0.05 + 0.6 + 0.15
      let a
      if (x < 0.1) a = (x * x) / 0.2
      else if (x < 0.7) a = 0.05 + (x - 0.1)
      else a = 0.65 + 0.15 - ((1 - x) * (1 - x)) / 0.6
      let pos = startRow + (a / area) * totalRows
      // 停下回弹
      if (tt > SPIN1) pos += Math.sin((tt - SPIN1) * 18) * Math.exp(-(tt - SPIN1) * 6) * 0.12
      return pos
    }

    // ── 每帧 ──
    MG.onRender((tt) => {
      const shot = shots.find((s) => tt < s.t1) || shots[shots.length - 1]
      const u = c01((tt - shot.t0) / (shot.t1 - shot.t0))
      let pose = shot.cam(u, tt - shot.t0, tt)
      // 调试用：params.debugCam = { pos:[x,y,z], look:[x,y,z], fov }（盒子局部坐标）直接指定机位，看某个零件的细节
      if (opts.debugCam) pose = { pos: B(...opts.debugCam.pos), look: B(...opts.debugCam.look), fov: opts.debugCam.fov || 40 }
      applyCam(pose)
      // 门
      box.setIris(smoother((tt - OPEN0) / (OPEN1 - OPEN0)))
      // 大炮
      cannons.forEach((c, k) => c.cn.fire(tt - fireScene[k]))
      // 骰子
      const s = tau(tt)
      for (const d of dice) {
        const vis = diePose(d, s, d.die.mesh.position, d.die.mesh.quaternion)
        d.die.mesh.visible = vis
      }
      // 老虎机
      slot.setLever(tt < LEVER ? 0 : tt < LEVER + 0.25 ? easeOut((tt - LEVER) / 0.25) : 1 - smooth((tt - LEVER - 0.35) / 0.6))
      slot.setReel(reelPos(tt))
      const winning = tt > SPIN1 + 0.15
      slot.setLights(tt, tt > SPIN0 && tt < SPIN1 ? 'spin' : winning ? 'win' : 'idle', winning ? 0.6 + 0.4 * Math.sin(tt * 9) : 0)
      // 胶片机：观片窗开灯、片盘转
      const run = c01((tt - projShot.t0) / 0.6)
      const acc = Math.max(0, tt - projShot.t0 - 0.3) * run
      proj.setRun(acc, tt)
      proj.screen.uniforms.on.value = c01((tt - projShot.t0 - 0.5) / 1.1)
      const ft = firstTex && firstTex.tex ? firstTex : placeholder(0, '')
      if (proj.screen.uniforms.map.value !== ft.tex) {
        proj.screen.uniforms.map.value = ft.tex
        proj.screen.uniforms.imgAspect.value = ft.aspect
      }
      // UI
      const uiOn = drawIntroUI(tt, { allShot, cardShot, CONG0, slotShot })
      if (uiOn) uiTex.needsUpdate = true
      const off = c01((tt - OFF0) / (OFF1 - OFF0))
      pass.render(scene, camera, { off: tt >= OFF0 ? Math.max(off, 0.0001) : 0, fade: tt > OFF1 + 0.05 ? 0 : c01(tt / 0.4), ui: uiOn ? uiTex : null })
    })

    // ── UI：点数标签、点数卡、选择卡、恭喜 ──
    const vals = dice.map((d) => d.value)
    const sum = vals.reduce((a, b) => a + b, 0) || result.sum
    let uiKey = ''
    function drawIntroUI(tt, S) {
      const parts = []
      // 顶部全景：每颗骰子旁边一个点数小牌 + 底下总点数
      const inAll = tt >= S.allShot.t0 && tt < S.cardShot.t1
      const inCard = tt >= S.cardShot.t0 && tt < S.cardShot.t1
      const inCong = tt >= S.CONG0 && tt < S.slotShot.t1
      if (!inAll && !inCong) {
        if (uiKey !== '') {
          ug.clearRect(0, 0, W, H)
          uiKey = ''
          return true
        }
        return false
      }
      ug.clearRect(0, 0, W, H)
      uiKey = 'x'
      if (inAll) {
        const a = c01((tt - S.allShot.t0 - 0.3) / 0.4) * (inCard ? 1 - c01((tt - S.cardShot.t0) / 0.3) : 1)
        dice.forEach((d, i) => {
          const p = B(...d.rest).project(camera)
          const x = (p.x * 0.5 + 0.5) * W
          const y = (-p.y * 0.5 + 0.5) * H
          const sc = backOut(c01((tt - S.allShot.t0 - 0.3 - i * 0.18) / 0.35)) * U
          if (sc <= 0) return
          ug.save()
          ug.globalAlpha = a
          ug.translate(x, y - 110 * U)
          ug.scale(sc / U, sc / U)
          tag(ug, String(d.value), 46 * U)
          ug.restore()
        })
        const sa = c01((tt - S.allShot.t0 - 1.0) / 0.4) * a
        if (sa > 0) {
          ug.save()
          ug.globalAlpha = sa
          ug.font = `900 ${84 * U}px ${sans}`
          ug.textAlign = 'center'
          ug.textBaseline = 'middle'
          ug.fillStyle = '#fff'
          ug.shadowColor = 'rgba(0,0,0,0.7)'
          ug.shadowBlur = 24 * U
          ug.fillText(`${vals.join(' + ')} = ${sum} 点`, W / 2, H - (P ? 300 : 120) * U)
          ug.restore()
        }
      }
      if (inCard) drawCards(tt - S.cardShot.t0)
      if (inCong) drawCongrats(tt - S.CONG0, S.slotShot.t1 - S.CONG0)
      void parts
      return true
    }
    function tag(g, text, r) {
      g.fillStyle = '#c8161a'
      g.strokeStyle = '#fff'
      g.lineWidth = 6 * U
      g.beginPath()
      g.arc(0, 0, r, 0, TAU)
      g.fill()
      g.stroke()
      g.fillStyle = '#fff'
      g.font = `900 ${r * 1.2}px ${sans}`
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText(text, 0, r * 0.06)
    }
    /** 选择卡流程（k = 进入这一段后的秒数，共 5 秒）：点数卡 → 选择卡（只有「继续」）→ 光标移到「继续」点下去 → 卡片滑走 */
    function drawCards(k) {
      const dim = c01(k / 0.4) * (1 - c01((k - 4.3) / 0.5))
      ug.fillStyle = `rgba(0,0,0,${0.6 * dim})`
      ug.fillRect(0, 0, W, H)
      const cw = (P ? 860 : 760) * U
      const ch = 520 * U
      const cx = W / 2
      // 点数卡：0.2–0.7 弹进来；1.4 往上缩
      const inA = backOut(c01((k - 0.2) / 0.5))
      const up = smoother((k - 1.4) / 0.6)
      const outAll = smoother((k - 3.8) / 0.5)
      const cyA = lerp(H / 2, H / 2 - (P ? 520 : 330) * U, up) + (1 - inA) * H * 0.6 - outAll * H
      const scA = lerp(1, 0.62, up)
      ug.save()
      ug.translate(cx, cyA)
      ug.scale(scA, scA)
      card(ug, -cw / 2, -ch / 2, cw, ch, '#1b1512', '#e9c46a')
      ug.fillStyle = '#e9c46a'
      ug.font = `900 ${54 * U}px ${font}`
      ug.textAlign = 'center'
      ug.textBaseline = 'middle'
      ug.fillText('本 次 点 数', 0, -ch / 2 + 80 * U)
      // 骰子小图
      const ds = 120 * U
      const gap = 40 * U
      const tw = vals.length * ds + (vals.length - 1) * gap
      vals.forEach((v, i) => drawDieFace(ug, -tw / 2 + i * (ds + gap), -ds / 2 + 10 * U, ds, v))
      ug.fillStyle = '#fff'
      ug.font = `900 ${80 * U}px ${sans}`
      ug.fillText(`${sum} 点`, 0, ch / 2 - 90 * U)
      ug.restore()
      // 选择卡：1.7 进来
      const inB = backOut(c01((k - 1.7) / 0.5))
      if (k > 1.7) {
        const cyB = H / 2 + (P ? 160 : 110) * U + (1 - inB) * H * 0.7 - outAll * H
        const bw = (P ? 900 : 860) * U
        const bh = 430 * U
        ug.save()
        ug.translate(cx, cyB)
        card(ug, -bw / 2, -bh / 2, bw, bh, '#f6f0e2', '#b3130f')
        ug.fillStyle = '#1b130c'
        ug.font = `900 ${56 * U}px ${font}`
        ug.textAlign = 'center'
        ug.textBaseline = 'middle'
        ug.fillText('是否开启本次人生？', 0, -bh / 2 + 85 * U)
        ug.fillStyle = '#6a5a44'
        ug.font = `900 ${34 * U}px ${font}`
        ug.fillText('人生内容将由转轮揭晓', 0, -bh / 2 + 155 * U)
        // 只有一个「继续」按钮（居中）：光标从右下移过去，3.3 秒点下去
        const btnW = 340 * U
        const btnH = 112 * U
        const byB = bh / 2 - 112 * U
        const down = k > 3.3 && k < 3.55
        ug.save()
        ug.translate(0, byB)
        ug.scale(down ? 0.92 : 1, down ? 0.92 : 1)
        button(ug, btnW, btnH, '继 续', '#b3130f', '#fff', k > 2.9 ? 1 : 0)
        ug.restore()
        const p0 = [bw * 0.42, bh * 0.85]
        const pOk = [40 * U, byB + 22 * U]
        const ca = smoother((k - 2.1) / 0.9)
        if (k > 2.1) cursor(ug, lerp(p0[0], pOk[0], ca), lerp(p0[1], pOk[1], ca), down)
        ug.restore()
      }
    } function drawCongrats(k, dur) {
      const a = c01(k / 0.3) * (1 - c01((k - dur + 0.4) / 0.4))
      ug.fillStyle = `rgba(0,0,0,${0.45 * a})`
      ug.fillRect(0, 0, W, H)
      const s = backOut(c01(k / 0.5), 1.4)
      ug.save()
      ug.globalAlpha = a
      ug.translate(W / 2, H / 2)
      ug.scale(s, s)
      const cw = (P ? 920 : 1000) * U
      const ch = 420 * U
      card(ug, -cw / 2, -ch / 2, cw, ch, '#1b1512', '#e9c46a')
      ug.textAlign = 'center'
      ug.textBaseline = 'middle'
      ug.fillStyle = '#e9c46a'
      ug.font = `900 ${50 * U}px ${font}`
      ug.fillText('恭 喜 你 抽 中', 0, -ch / 2 + 90 * U)
      let fs = 104
      ug.font = `900 ${fs * U}px ${font}`
      while (ug.measureText(winLabel).width > cw - 100 * U && fs > 40) {
        fs -= 4
        ug.font = `900 ${fs * U}px ${font}`
      }
      ug.fillStyle = '#ffffff'
      ug.shadowColor = 'rgba(233,196,106,0.6)'
      ug.shadowBlur = 30 * U
      ug.fillText(winLabel, 0, 25 * U)
      ug.shadowBlur = 0
      ug.fillStyle = '#b9a98a'
      ug.font = `900 ${34 * U}px ${font}`
      ug.fillText(`${sum} 点人生`, 0, ch / 2 - 60 * U)
      ug.restore()
    }

    return { shots, knots, tau, end: END, fireScene, winRow, startRow }
  }

  // ════════════════════════════════════════════════════════════════════
  // 第二段：电脑放映 + 打印照片
  // ════════════════════════════════════════════════════════════════════
  function buildPlay() {
    // 远处（桌前地上）一堆照片只差几厘米高：近平面推远，深度精度才够，照片不会互相穿插闪烁
    camera.near = 1
    camera.far = 500
    camera.updateProjectionMatrix()
    const shots = (Array.isArray(opts.shots) ? opts.shots : []).map((s, i) => ({ i, t0: Number(s.t0) || 0, t1: Number(s.t1) || 0, img: s.img, text: s.text || '' })).sort((a, b) => a.t0 - b.t0)
    shots.forEach((s, i) => {
      if (s.t1 <= s.t0) s.t1 = (shots[i + 1]?.t0 ?? s.t0 + 4)
    })
    const subs = Array.isArray(opts.subs) ? opts.subs : []
    const printed = clamp(Math.round(opts.printed || 0), 0, 2000)
    const power = opts.power !== false
    const POW0 = power ? 0.35 : -10
    const POW1 = POW0 + 1.3
    const texs = shots.map((s) => (s.img ? loadTex(s.img) : null))
    const getTex = (i) => {
      const o = texs[i]
      return o && o.tex ? o : (texs[i] = placeholder(shots[i].i + printed, shots[i].text))
    }
    // 之前分段掉在地上的照片：只要个缩略图
    // carry：上一段最后一张分镜放完时那一段已经结束了 —— 它的打印动画在这一段开头接着放（不算进地上的静态堆）
    const carry = opts.carry && printed > 0 ? opts.carry : null
    const pile = []
    const pileImgs = Array.isArray(opts.pileImgs) ? opts.pileImgs : []
    for (let k = 0; k < printed - (carry ? 1 : 0); k++) pile.push({ k, tex: pileImgs[k] ? loadTex(pileImgs[k], 320) : null })

    // 照片落点：桌子正前方地上，一片乱堆
    const fy = desk.floorY
    // 螺旋往外铺：每张落在上一张旁边，压到谁就比它高 0.06（全部是平放的纸，高度错开 = 不会穿插）
    const landCache = []
    const land = (k) => {
      while (landCache.length <= k) {
        const j = landCache.length
        const ang = j * 2.39996
        const rad = 2.6 * Math.sqrt(j) + hash(j * 7.1) * 1.2
        const x = PR_POS.x - 3 + Math.cos(ang) * rad * 1.35
        const z = desk.front + 9 + Math.sin(ang) * rad * 0.9
        const yaw = (hash(j * 5.3) - 0.5) * 2.4
        let under = 0
        // 两张照片中心离得比对角线（≈7.4）近就可能压到：压到谁就比它高一层
        for (const q of landCache) if (Math.hypot(q.x - x, q.z - z) < 7.6) under = Math.max(under, q.under + 1)
        landCache.push({ x, z, yaw, under, y: fy + 0.05 + under * 0.06 })
      }
      return landCache[k]
    }
    const mouthW = printer.group.localToWorld(new THREE.Vector3(0, printer.mouth.y, printer.mouth.z))
    const prDir = new THREE.Vector3(Math.sin(printer.group.rotation.y), 0, Math.cos(printer.group.rotation.y))
    // 一张照片的动画：k 秒（0 = 开始打印）
    const PRINT = { eject: 1.6, push: 0.5, fall: 1.7 }
    const printPose = (k, idx, obj, len) => {
      const L = land(idx)
      if (k < PRINT.eject + PRINT.push) {
        // 平着从出纸口往外吐（图朝上）；吐完被后面推一下，滑到托板外沿翻下去
        const e = smooth(c01(k / PRINT.eject))
        const out = e * len * 0.92 + Math.max(0, k - PRINT.eject) * len * 0.6
        obj.position.copy(mouthW).addScaledVector(prDir, out - len / 2)
        obj.position.y += Math.sin(k * 40) * 0.01 * (k < PRINT.eject ? 1 : 0)
        const tip = smooth((k - PRINT.eject) / PRINT.push)
        obj.rotation.set(-Math.PI / 2 + tip * 0.9, printer.group.rotation.y, 0, 'YXZ')
        obj.rotation.order = 'YXZ'
        obj.rotation.set(-Math.PI / 2 + tip * 0.9, printer.group.rotation.y, 0)
        return 0
      }
      const f = c01((k - PRINT.eject - PRINT.push) / PRINT.fall)
      const s = obj.position
      const startP = mouthW.clone().addScaledVector(prDir, len * 0.72)
      // 下落：前段像自由落体，后段被空气托住（纸），左右飘
      const yf = easeIn(f, 1.6)
      s.set(lerp(startP.x, L.x, smooth(f)) + Math.sin(f * 7 + idx) * 1.6 * (1 - f), lerp(startP.y, L.y, yf), lerp(startP.z, L.z, smooth(f)) + Math.cos(f * 5 + idx) * 1.0 * (1 - f))
      const flat = smoother(f)
      obj.rotation.order = 'YXZ'
      const tx = Math.sin(f * 9 + idx) * 0.7 * (1 - f)
      const tz = Math.sin(f * 6 + idx * 2) * 0.5 * (1 - f)
      const rx = lerp(0.9, 0, flat) + tx
      obj.rotation.set(-Math.PI / 2 + rx, lerp(printer.group.rotation.y, L.yaw, flat), tz)
      const bend = Math.sin(f * 10 + idx) * (1 - f)
      // 落地前：照片最低的那个角不能低于落点（落点已经比它压着的那几张高一层），不然会插进下面那堆里
      const halfL = len / 2 + 0.1
      const halfW = PW / 2 + 0.1
      s.y = Math.max(s.y, L.y + halfL * Math.abs(Math.sin(rx)) + halfW * Math.abs(Math.sin(tz)) + Math.abs(bend) * 0.6 * 0.04 * halfL * halfL)
      return bend
    }
    // 照片网格：每张一份（同一时间最多两三张在动，地上的都是静的）
    const PW = 5.4
    const prints = []
    const makePrint = (k, tex) => {
      const pr = createPrint(THREE, { w: PW, aspect: 4 / 3, map: tex })
      scene.add(pr.group)
      prints.push({ k, pr })
      return pr
    }
    for (const p of pile) {
      const pr = makePrint(p.k, p.tex && p.tex.tex)
      const L = land(p.k)
      pr.group.position.set(L.x, L.y, L.z)
      pr.group.rotation.order = 'YXZ'
      pr.group.rotation.set(-Math.PI / 2, L.yaw, 0)
      p.pr = pr
    }
    const live = shots.map((s, i) => ({ s, i, idx: printed + i, pr: null }))
    if (carry) {
      const ct = loadTex(carry.img, 640)
      live.unshift({ s: { t1: 0 }, i: -1, idx: printed - 1, pr: null, tex: () => (ct && ct.tex ? ct.tex : placeholder(printed - 1, '').tex) })
    }

    // 字幕画布（屏幕下沿）
    const subCv = document.createElement('canvas')
    subCv.width = 1024
    subCv.height = 768
    const sg = subCv.getContext('2d')
    const subTex = new THREE.CanvasTexture(subCv)
    subTex.colorSpace = THREE.SRGBColorSpace
    let subKey = null
    pc.screen.uniforms.sub.value = subTex

    // 镜头：横屏 —— 中景（电脑 + 打印机），每隔几张推近一次；竖屏 —— 上面是屏幕、下面看得到桌前地上的照片堆
    const scr = pc.group.localToWorld(new THREE.Vector3(0, pc.size.sy, pc.size.fz))
    const camFor = (tt) => {
      const i = Math.max(0, shots.findIndex((s) => tt < s.t1))
      const mode = P ? 'portrait' : i % 5 === 3 ? 'tight' : 'mid'
      const k = shots[i] ? c01((tt - shots[i].t0) / Math.max(0.5, shots[i].t1 - shots[i].t0)) : 0
      const drift = Math.sin(tt * 0.21) * 0.6
      if (mode === 'tight') return { pos: new THREE.Vector3(scr.x + drift, scr.y + 0.3, scr.z + lerp(22, 20, k)), look: scr.clone(), fov: 30 }
      if (mode === 'portrait') {
        // 竖屏：重点是电脑屏幕 —— 屏幕（加边框）占满宽度，打印机和地上的照片留在画面外，收尾才拍
        return { pos: new THREE.Vector3(scr.x + drift * 0.4, scr.y + 1.2, scr.z + lerp(52, 50, k)), look: new THREE.Vector3(scr.x + drift * 0.2, scr.y - 0.6, scr.z), fov: 30, rawFov: true }
      }
      return { pos: new THREE.Vector3(scr.x + 6 + drift, scr.y + 1.5, scr.z + lerp(45, 43, k)), look: new THREE.Vector3(scr.x + 6, scr.y - 2, scr.z), fov: 27 }
    }
    const TAIL = opts.tail ? Math.max(2, Number(opts.tailSec) || 5) : 0
    const tail0 = DUR - TAIL
    const tailCam = (u) => {
      const a = smoother(u)
      if (P) {
        // 竖屏收尾：从屏幕拉开，摇到打印机，再慢慢往下摇到地上那堆照片
        const back = smoother(c01(u / 0.45))
        const down = smoother(c01((u - 0.45) / 0.55))
        const pr = new THREE.Vector3(PR_POS.x, 2, PR_POS.z)
        const fl = new THREE.Vector3(PR_POS.x - 3, fy + 2, desk.front + 9)
        return {
          pos: new THREE.Vector3(lerp(scr.x, 8, back), lerp(scr.y + 1.2, lerp(6, -10, down), back), lerp(scr.z + 50, 104, back)),
          look: new THREE.Vector3(lerp(scr.x, 9, back), lerp(scr.y - 0.6, lerp(pr.y, fl.y, down), back), lerp(scr.z, lerp(pr.z, fl.z, down), back)),
          fov: lerp(30, 40, back),
          rawFov: true
        }
      }
      return {
        pos: new THREE.Vector3(lerp(scr.x + 6, 4, a), lerp(scr.y + 1.5, 24, a), lerp(scr.z + 43, 82, a)),
        look: new THREE.Vector3(lerp(scr.x + 6, 8, a), lerp(scr.y - 2, fy + 8, a), lerp(scr.z, desk.front + 2, a)),
        fov: 30
      }
    }

    if (sfxOn) {
      if (power) MG.sfx('electric', { at: POW0 + 0.05, gain: -14 })
      live.forEach((l) => {
        if (l.s.t1 < DUR - 0.5) MG.sfx('mech', { at: l.s.t1 + 0.1, gain: -20 })
      })
    }

    MG.onRender((tt) => {
      const pose = TAIL && tt > tail0 ? tailCam((tt - tail0) / TAIL) : camFor(tt)
      applyCam(pose)
      // 屏幕：开机 → 当前分镜（换镜头时 0.18 秒雪花 + 交叉）
      const u = pc.screen.uniforms
      u.on.value = power ? c01((tt - POW0) / (POW1 - POW0)) : 1
      u.time.value = tt
      pc.setLed(tt > POW0)
      let cur = -1
      for (let i = 0; i < shots.length; i++) if (tt >= shots[i].t0 - 0.001) cur = i
      if (cur < 0) cur = 0
      if (shots.length) {
        const s = shots[cur]
        const tx = getTex(cur)
        u.map.value = tx.tex
        u.imgAspect.value = tx.aspect
        u.mixT.value = 0
        // Ken Burns：每张慢慢推近或者平移（按编号换方向）
        const kb = c01((tt - s.t0) / Math.max(1, s.t1 - s.t0))
        const dir = (s.i + printed) % 4
        const z = dir % 2 ? lerp(1.0, 1.08, kb) : lerp(1.08, 1.0, kb)
        const ox = dir === 2 ? lerp(-0.02, 0.02, kb) : dir === 3 ? lerp(0.02, -0.02, kb) : 0
        u.ken.value.set(z, ox, 0, 0)
        const sinceCut = tt - s.t0
        u.noise.value = cur > 0 && sinceCut < 0.18 ? 0.55 * (1 - sinceCut / 0.18) : 0
      }
      // 字幕
      const sub = subs.find((x) => tt >= x.t0 && tt < x.t1)
      const sk = sub ? sub.text : ''
      if (sk !== subKey) {
        subKey = sk
        sg.clearRect(0, 0, 1024, 768)
        if (sk) {
          let fs = 46
          sg.font = `900 ${fs}px ${font}`
          while (sg.measureText(sk).width > 900 && fs > 24) {
            fs -= 2
            sg.font = `900 ${fs}px ${font}`
          }
          sg.textAlign = 'center'
          sg.textBaseline = 'middle'
          sg.lineWidth = 8
          sg.strokeStyle = 'rgba(0,0,0,0.85)'
          sg.strokeText(sk, 512, 690)
          sg.fillStyle = '#fff6d8'
          sg.fillText(sk, 512, 690)
        }
        subTex.needsUpdate = true
      }
      u.subA.value = sk ? 1 : 0
      // 打印：每张分镜放完开始打
      let busy = false
      for (const l of live) {
        const k = tt - l.s.t1
        if (k < 0) {
          if (l.pr) l.pr.group.visible = false
          continue
        }
        if (!l.pr) l.pr = makePrint(l.idx, l.tex ? l.tex() : getTex(l.i).tex)
        l.pr.group.visible = true
        if (k < PRINT.eject) busy = true
        const b = printPose(k, l.idx, l.pr.group, l.pr.h)
        l.pr.bend(b * 0.6)
      }
      printer.setBusy(tt, busy)
      pass.render(scene, camera, { fade: power ? 1 : c01(tt / 0.2) + 1 })
    })
    return { shots, prints, end: DUR }
  }

  // ── 共用：相机 ──
  function applyCam(pose) {
    camera.position.copy(pose.pos)
    camera.up.copy(pose.up || new THREE.Vector3(0, 1, 0))
    camera.lookAt(pose.look)
    const f = pose.rawFov ? pose.fov : fovFix(pose.fov)
    if (camera.fov !== f) {
      camera.fov = f
      camera.updateProjectionMatrix()
    }
    camera.updateMatrixWorld()
  }
  /** 二次贝塞尔：a → mid → b（位置、看点、视角、上方向都走） */
  function bez(a, m, b, w) {
    const q = (x, y, z) => x.clone().multiplyScalar((1 - w) * (1 - w)).addScaledVector(y, 2 * w * (1 - w)).addScaledVector(z, w * w)
    const ua = a.up || new THREE.Vector3(0, 1, 0)
    const um = m.up || new THREE.Vector3(0, 1, 0)
    const ub = b.up || new THREE.Vector3(0, 1, 0)
    return { pos: q(a.pos, m.pos, b.pos), look: q(a.look, m.look, b.look), fov: (1 - w) * (1 - w) * a.fov + 2 * w * (1 - w) * m.fov + w * w * b.fov, up: q(ua, um, ub).normalize() }
  }
  function blend(a, b, w) {
    const up = (a.up || new THREE.Vector3(0, 1, 0)).clone().lerp(b.up || new THREE.Vector3(0, 1, 0), w).normalize()
    return { pos: a.pos.clone().lerp(b.pos, w), look: a.look.clone().lerp(b.look, w), fov: lerp(a.fov, b.fov, w), up }
  }

  // ── 共用：画卡片 ──
  function card(g, x, y, w, h, bg, line) {
    g.save()
    g.shadowColor = 'rgba(0,0,0,0.55)'
    g.shadowBlur = 50 * U
    g.shadowOffsetY = 20 * U
    rrect(g, x, y, w, h, 36 * U)
    g.fillStyle = bg
    g.fill()
    g.restore()
    g.lineWidth = 6 * U
    g.strokeStyle = line
    rrect(g, x + 14 * U, y + 14 * U, w - 28 * U, h - 28 * U, 26 * U)
    g.stroke()
  }
  function button(g, w, h, text, bg, fg, glow) {
    g.save()
    if (glow) {
      g.shadowColor = 'rgba(255,80,60,0.8)'
      g.shadowBlur = 30 * U * glow
    }
    rrect(g, -w / 2, -h / 2, w, h, h / 2)
    g.fillStyle = bg
    g.fill()
    g.restore()
    g.fillStyle = fg
    g.font = `900 ${46 * U}px ${font}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(text, 0, 3 * U)
  }
  function cursor(g, x, y, down) {
    g.save()
    g.translate(x, y)
    const s = (down ? 0.9 : 1) * U * 1.5
    g.scale(s, s)
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(0, 34)
    g.lineTo(9, 26)
    g.lineTo(16, 41)
    g.lineTo(22, 38)
    g.lineTo(15, 24)
    g.lineTo(26, 24)
    g.closePath()
    g.fillStyle = '#fff'
    g.strokeStyle = '#000'
    g.lineWidth = 2.5
    g.fill()
    g.stroke()
    g.restore()
  }
  function drawDieFace(g, x, y, s, v) {
    const P2 = {
      1: [[0.5, 0.5]],
      2: [[0.27, 0.27], [0.73, 0.73]],
      3: [[0.25, 0.25], [0.5, 0.5], [0.75, 0.75]],
      4: [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]],
      5: [[0.25, 0.25], [0.75, 0.25], [0.5, 0.5], [0.25, 0.75], [0.75, 0.75]],
      6: [[0.27, 0.23], [0.73, 0.23], [0.27, 0.5], [0.73, 0.5], [0.27, 0.77], [0.73, 0.77]]
    }
    rrect(g, x, y, s, s, s * 0.16)
    g.fillStyle = '#f3ead6'
    g.fill()
    for (const [px, py] of P2[v] || []) {
      g.fillStyle = v === 1 || v === 4 ? '#c8161a' : '#1a1612'
      g.beginPath()
      g.arc(x + px * s, y + py * s, s * (v === 1 ? 0.15 : 0.085), 0, TAU)
      g.fill()
    }
  }
}

/** 三次 Hermite 曲线：keys = [[x, 值, 斜率], …]（x 从小到大），两头之外取端点值 */
function hermite(x, keys) {
  if (x <= keys[0][0]) return keys[0][1]
  for (let i = 1; i < keys.length; i++) {
    const [x0, y0, m0] = keys[i - 1]
    const [x1, y1, m1] = keys[i]
    if (x <= x1) {
      const h = x1 - x0
      const t = (x - x0) / h
      const t2 = t * t
      const t3 = t2 * t
      return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * m0 + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * h * m1
    }
  }
  return keys[keys.length - 1][1]
}
/** 没有烘焙结果时的摆法（和 diceLifePhysics.ts 的 dlCannons 一致；有烘焙时直接用 bake.cannons） */
function cannonLayout(n) {
  const angs = n <= 1 ? [Math.PI / 3] : n === 2 ? [Math.PI / 3, -Math.PI / 3] : [Math.PI / 3, -Math.PI / 3, Math.PI]
  const r = CANNON_DEF.rC
  return angs.map((ang, k) => {
    const x = Math.sin(ang) * r
    const z = -Math.cos(ang) * r
    return { k, ang, x, y: PAN.rw + PAN.ringH + CANNON_DEF.plinth, z, heading: Math.atan2(-x, -z) + CANNON_DEF.yaw, pitch: -CANNON_DEF.pitch }
  })
}
/** 没有烘焙结果时的镜头表（和 diceLifePhysics.ts 的 DL_SHOTS / dlIntroPlan 同一套常数；有烘焙时用 bake.plan） */
function fallbackPlan(n) {
  const T0 = 9.0 + 0.8
  const fire = [0, 1.2, 2.4].slice(0, n).map((f) => T0 + f)
  const shots = [{ name: 'door', t0: 0, t1: 9.0 }]
  let t = 9.0
  for (let k = 1; k < n; k++) {
    shots.push({ name: k === 1 ? 'axis' : `cannon${k - 1}`, t0: t, t1: fire[k] - 0.5 })
    t = fire[k] - 0.5
  }
  shots.push({ name: n === 1 ? 'axis' : `cannon${n - 1}`, t0: t, t1: fire[n - 1] + 0.6 })
  t = fire[n - 1] + 0.6
  shots.push({ name: 'top', t0: t, t1: t + 2.5 })
  t += 2.5
  for (const [name, d] of [['all', 3.4], ['card', 5.0], ['toSlot', 3.4], ['slot', 9.8], ['toProj', 2.8], ['proj', 3.8], ['off', 1.7]]) {
    shots.push({ name, t0: t, t1: t + d })
    t += d
  }
  return { T0, fire, shots, end: t }
}
function defaultRows(n) {
  const out = []
  for (let s = n; s <= n * 6; s++) out.push({ pts: s, label: `${s} 点人生` })
  return out
}
