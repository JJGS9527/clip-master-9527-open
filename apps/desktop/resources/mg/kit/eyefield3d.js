/**
 * MGKit.eyefield3d —— 众目睽睽（three.js，ES 模块）：一大片眼球像半个碗一样把中间一排「字幕方块」围住，
 * 方块正面是字，换一句字幕就把要换字的那几块往上翻一面；眼球平时自己乱转、瞳孔一缩一放，
 * 方块翻的时候才有七成眼球「盯一下」（每颗只盯翻转时长的一半，而且一颗接一颗错开）；镜头一直很慢很平滑地左右、前后摇。
 * 三维动效 风格12（编排工具）生成的场景就是它。
 *
 *   <canvas id="gl"></canvas><div id="ui"></div>
 *   <script type="module">
 *     import { createEyeField } from 'kb-mg://lib/mg/kit/eyefield3d.js'
 *     await createEyeField({ canvas: '#gl', ui: '#ui', ...MG.params })
 *   </script>
 *
 * 参数：
 *   slots      方块个数 = 一条字幕最多几个字（默认 11）
 *   lines      [{ t0, t1, text, hi?: [第几个字要强调…] }]  —— 字幕，t0 开始念、t1 念完（秒）；text 不带标点、不超过 slots 个字
 *   theme      { bg, fog, key, fill, rim, accent, vignette }       —— 色调（工具从 shared/eyefieldParts.ts 的 EF_THEMES 取）
 *   block      { face, ink, blank, edge, roughness, metalness, font } —— 方块材质（EF_BLOCKS）
 *   iris       'mix' | 'blue' | 'brown' | 'green' | 'gray' | 'amber' | 'red'（eyeball3d.js 的 IRISES）
 *   eyes       眼球个数上限（默认 72）
 *   gaze       方块翻转时盯过去的眼球比例（默认 0.7）
 *   sway       镜头摇晃幅度（默认 1，0 = 不摇）
 *   flipSec    一块方块翻一面要几秒（默认 0.7）；stagger 相邻两块错开几秒（默认 0.06，从中间往两边）
 *   lead       方块比开口提前几秒翻（默认 0.22）
 *   sfx        true = 每次换字幕配一声轻的「咔哒」
 *
 * 编排（全部由 t 算出来，抽帧可以随便跳）：
 *   ① 每条字幕的字从中间往两边排进方块（5 个字放在 11 块的正中 5 块），只翻字变了的那几块，从中间那块先翻、往两边一块接一块；
 *   ② 一次换字幕 = 一个「翻转窗口」[第一块开始翻, 最后一块翻完]，长度 T。每颗眼球按 hash 决定这一次盯不盯（比例 gaze），
 *      盯的那些按顺序把开始时间均匀错开在 [窗口开始, 窗口结束 - T/2]，每颗盯 T/2，盯的是那一刻正在翻的方块；盯的时候瞳孔缩一下；
 *   ③ 不盯的时候：每颗眼球有自己的节奏，隔 1.4–3.6 秒猛地一转（扫视）看向别处，偶尔看镜头，瞳孔慢慢呼吸、时不时放大；
 *   ④ 镜头：几组很慢的正弦叠在一起左右、前后（推拉）摇，外加一点点上下和侧倾，一直看着方块。
 */
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { createEyeballs } from './eyeball3d.js'

const TAU = Math.PI * 2
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const c01 = (v) => clamp(v, 0, 1)
const lerp = (a, b, t) => a + (b - a) * t
const hash = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}
const smooth = (x) => {
  const t = c01(x)
  return t * t * (3 - 2 * t)
}
/** 方块翻面：先慢后快、落下时冲过一点点再弹回（机械翻牌的手感） */
const flipEase = (x) => {
  const t = c01(x)
  const s = 1.25
  const u = t - 1
  return 1 + (s + 1) * u * u * u + s * u * u
}
/** 眼球扫视：很快到位（三次缓出） */
const sacc = (x) => 1 - Math.pow(1 - c01(x), 3)

const FONTS = {
  serif: '"Noto Serif SC","Source Han Serif SC","Songti SC",serif',
  sans: '"Noto Sans SC","Source Han Sans SC","Microsoft YaHei",sans-serif'
}
const DEF_THEME = { bg: '#000000', fog: 0.3, key: '#fff6ee', fill: '#c8d4e2', rim: '#ffe2d4', accent: '#d82a20', vignette: 0, exposure: 1.0 }
const DEF_BLOCK = { face: '#e6ddca', ink: '#120e0b', blank: '#cfc5b2', edge: '#a89d89', roughness: 0.62, metalness: 0.0, font: 'serif' }
/** 每翻一次，正面换成哪一个面（BoxGeometry 的材质序号）：+z → -y → -z → +y → +z …（绕 x 轴往上翻） */
const FACE_SEQ = [4, 3, 5, 2]

export async function createEyeField(opts = {}) {
  const { width: W, height: H, duration: D } = MG.config
  const P = H > W * 1.08
  const theme = { ...DEF_THEME, ...(opts.theme || {}) }
  const block = { ...DEF_BLOCK, ...(opts.block || {}) }
  const N = clamp(Math.round(opts.slots ?? 11), 3, 20)
  const flipSec = clamp(opts.flipSec ?? 0.7, 0.3, 1.6)
  const stagger = clamp(opts.stagger ?? 0.06, 0, 0.3)
  const lead = clamp(opts.lead ?? 0.22, 0, 1)
  const gazeShare = clamp(opts.gaze ?? 0.7, 0, 1)
  const swayAmt = clamp(opts.sway ?? 1, 0, 3)
  const maxEyes = clamp(Math.round(opts.eyes ?? 72), 8, 220)
  const font = FONTS[block.font] || FONTS.serif
  const lines = (Array.isArray(opts.lines) ? opts.lines : [])
    .map((l) => ({ t0: Number(l.t0) || 0, t1: Number(l.t1) || 0, chars: [...String(l.text || '')].filter((c) => c.trim()).slice(0, N), hi: new Set(Array.isArray(l.hi) ? l.hi : []) }))
    .filter((l) => l.chars.length)
    .sort((a, b) => a.t0 - b.t0)
  for (const l of lines) if (l.t1 <= l.t0) l.t1 = l.t0 + 1.5

  MG.delay(document.fonts.load(`900 120px ${font}`).catch(() => null).then(() => document.fonts.ready))
  await document.fonts.ready

  // ── 字幕 → 每块方块的翻面事件 ──────────────────────────────────────
  // 从中间往两边：L 个字放在 [start, start+L)，start = floor((N-L)/2)；翻的顺序也是离中间越近越先
  const mid = (N - 1) / 2
  const order = (i) => Math.abs(i - mid)
  /** 每块方块的状态序列：states[i] = [{ at（开始翻）, ch, hi }]，第 0 个是空白 */
  const states = Array.from({ length: N }, () => [{ at: -1, ch: '', hi: false }])
  /** 每次换字幕的翻转窗口：{ ws, we, flips: [{ i, a, b }] } */
  const windows = []
  const lastEnd = Array(N).fill(-1)
  const cur = Array.from({ length: N }, () => ({ ch: '', hi: false }))
  const apply = (at0, want) => {
    const changed = []
    for (let i = 0; i < N; i++) if (want[i].ch !== cur[i].ch || want[i].hi !== cur[i].hi) changed.push(i)
    if (!changed.length) return
    const ranks = [...new Set(changed.map(order))].sort((a, b) => a - b)
    const flips = []
    for (const i of changed) {
      let a = at0 + ranks.indexOf(order(i)) * stagger
      // 同一块上一次还没翻完：接着翻（不叠在一起）
      if (a < lastEnd[i] + 0.02) a = lastEnd[i] + 0.02
      states[i].push({ at: a, ch: want[i].ch, hi: want[i].hi })
      lastEnd[i] = a + flipSec
      cur[i] = want[i]
      flips.push({ i, a, b: a + flipSec })
    }
    windows.push({ ws: Math.min(...flips.map((f) => f.a)), we: Math.max(...flips.map((f) => f.b)), flips })
  }
  const blankRow = () => Array.from({ length: N }, () => ({ ch: '', hi: false }))
  lines.forEach((l, k) => {
    const want = blankRow()
    const s0 = Math.floor((N - l.chars.length) / 2)
    l.chars.forEach((ch, j) => (want[s0 + j] = { ch, hi: l.hi.has(j) }))
    apply(Math.max(0.05, l.t0 - lead), want)
    // 和下一句隔得久（或者是最后一句）：念完 0.5 秒后翻回空白
    const next = lines[k + 1]
    const gap = next ? next.t0 - l.t1 : Infinity
    if (gap > 1.6) {
      const outAt = Math.min(l.t1 + 0.5, (next ? next.t0 - lead - flipSec - 0.2 : D - flipSec - 0.3))
      if (outAt > l.t0) apply(outAt, blankRow())
    }
  })

  // ── three.js ──
  const canvas = typeof opts.canvas === 'string' ? document.querySelector(opts.canvas) : opts.canvas
  // Use a fixed sample grid for thin specular highlights. Driver MSAA resolves
  // moved between adjacent colour values when a scene was reopened.
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
  const gl = renderer.getContext()
  gl.disable(gl.DITHER)
  renderer.setPixelRatio(Math.max(1, Math.min(1.5, 2880 / Math.max(W, H))))
  renderer.setSize(W, H, false)
  // 中性色调映射：颜色不发灰、不偏色（ACES 会把高光压平、整体发闷）
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = theme.exposure
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(theme.bg)
  // 环境反射：一间全黑的屋子里挂几块灯箱 —— 眼球上只反出几块干净锐利的「窗户」高光，
  // 不会像普通的灰色房间环境那样给整颗眼球蒙上一层灰膜（画面浑浊的来源）
  const pmrem = new THREE.PMREMGenerator(renderer)
  const envScene = new THREE.Scene()
  envScene.background = new THREE.Color(0x000000)
  const panel = (w, h, x, y, z, k) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k), side: THREE.DoubleSide }))
    m.position.set(x, y, z)
    m.lookAt(0, 0, 0)
    envScene.add(m)
  }
  panel(6, 4, -5, 6, 7, 6) // 左上的大灯箱（窗户高光）
  panel(1.2, 7, 8, 1, 5, 3) // 右边一条长灯
  panel(3, 3, 0, 9, -2, 1.5) // 顶上一块弱一点的
  panel(10, 2, 0, -8, 4, 0.25) // 地上一点反光（眼球下沿不至于全黑）
  const environment = pmrem.fromScene(envScene, 0.02)
  scene.environment = environment.texture
  pmrem.dispose()
  envScene.traverse(obj => { obj.geometry?.dispose(); obj.material?.dispose() })
  envScene.clear()
  scene.environmentIntensity = 1

  // 画幅：方块一排的宽度占画面宽度的 fill（竖屏几乎占满、横屏留出两边的眼球）
  const FOV = 40
  const tanH = Math.tan((FOV / 2) * (Math.PI / 180))
  const aspect = W / H
  const S = 1
  const GAP = 0.14
  const rowW = N * (S + GAP) - GAP
  const fill = P ? 0.9 : aspect > 1.5 ? 0.58 : 0.72
  const Dz = rowW / (fill * 2 * tanH * aspect)
  const camera = new THREE.PerspectiveCamera(FOV, aspect, 0.1, Dz * 6)
  // 雾按场景大小算：碗底（方块后面约 0.55 倍镜头距离）的眼球大约暗一半，前后有层次
  scene.fog = new THREE.FogExp2(theme.bg, theme.fog / Dz)

  const key = new THREE.DirectionalLight(theme.key, 1.7)
  key.position.set(-Dz * 0.5, Dz * 0.7, Dz * 0.9)
  scene.add(key)
  const fillL = new THREE.DirectionalLight(theme.fill, 0.4)
  fillL.position.set(Dz * 0.8, -Dz * 0.2, Dz * 0.6)
  scene.add(fillL)
  const rim = new THREE.DirectionalLight(theme.rim, 0.9)
  rim.position.set(Dz * 0.2, Dz * 0.4, -Dz)
  scene.add(rim)
  scene.add(new THREE.HemisphereLight(0xffffff, 0x000000, 0.12))

  // ── 眼球：铺在一个碗面上（中间在方块后面，越往画面边缘越往镜头这边弯过来） ──
  // 屏幕坐标 (sx, sy ∈ [-1.15, 1.15]) → 离镜头多远 zc → 世界坐标；按「先大后小」往空地里塞
  const depthAt = (sx, sy) => {
    const r = Math.min(1.25, Math.hypot(sx * (P ? 0.9 : 1), sy * (P ? 1 : 0.9)) / 1.35)
    return Dz * (0.6 + 0.95 * (1 - r * r))
  }
  const placed = []
  const rowHalfY = (S * 0.5 + 0.2) / (Dz * tanH)
  const rowHalfX = (rowW * 0.5 + 0.3) / (Dz * tanH * aspect)
  for (let n = 0; n < 6000 && placed.length < maxEyes; n++) {
    const sx = (hash(n * 1.731 + 0.31) * 2 - 1) * 1.18
    const sy = (hash(n * 2.917 + 7.13) * 2 - 1) * 1.18
    const zc = depthAt(sx, sy)
    // 先大后小：前面的候选个头大，越往后越小，空隙里塞小的
    const big = 1 - n / 6000
    const ar = (P ? 0.07 : 0.085) + (P ? 0.15 : 0.13) * Math.pow(big, 1.6) * (0.55 + hash(n * 4.41) * 0.45)
    // 屏幕上的圆（按短边算半径），和已有的不能叠太多；字幕那一排前面不放
    const ax = ar * (P ? 1 : 1 / aspect)
    const ay = ar * (P ? aspect : 1)
    const front = Dz - zc > -S
    if (front && Math.abs(sy) < rowHalfY + ay && Math.abs(sx) < rowHalfX + ax) continue
    let ok = true
    for (const e of placed) {
      const dx = (sx - e.sx) / (ax + e.ax)
      const dy = (sy - e.sy) / (ay + e.ay)
      if (dx * dx + dy * dy < 0.86) {
        ok = false
        break
      }
    }
    if (!ok) continue
    const rWorld = ar * zc * tanH * (P ? aspect : 1) * 0.98
    const pos = new THREE.Vector3(sx * zc * tanH * aspect, sy * zc * tanH, Dz - zc)
    placed.push({ sx, sy, ax, ay, zc, r: rWorld, pos })
  }
  const NE = placed.length
  const eyes = createEyeballs(THREE, { count: NE, iris: opts.iris || 'mix', seed: 5 })
  scene.add(eyes.group)
  // 每颗眼球的个性
  const E = placed.map((e, i) => ({
    ...e,
    roll: hash(i * 9.13) * TAU,
    period: 1.4 + hash(i * 3.71) * 2.2,
    phase: hash(i * 6.17) * 4,
    pupil0: 0.3 + hash(i * 2.23) * 0.16,
    breath: 0.35 + hash(i * 8.8) * 0.4,
    // 静止时大致朝哪看（朝着方块那一排，带点偏）
    home: new THREE.Vector3(0, 0, Dz * 0.35).sub(e.pos).normalize()
  }))

  // ── 每颗眼球的「盯一下」：按翻转窗口排好 ──
  const blockPos = (i) => new THREE.Vector3((i - mid) * (S + GAP), 0, 0)
  /** glances[e] = [{ s, e, blk }] */
  const glances = E.map(() => [])
  windows.forEach((w, k) => {
    const T = w.we - w.ws
    const dur = T / 2
    const chosen = E.map((_, i) => i).filter((i) => hash(i * 13.37 + k * 71.3 + 0.5) < gazeShare)
    // 错开的顺序按 hash 打乱
    chosen.sort((a, b) => hash(a * 3.3 + k * 1.7) - hash(b * 3.3 + k * 1.7))
    chosen.forEach((ei, r) => {
      const s = w.ws + (chosen.length > 1 ? r / (chosen.length - 1) : 0) * (T - dur)
      const m = s + dur / 2
      // 盯那一刻正在翻的方块；没有就盯翻的时间离得最近的那块（同样近的挑离这颗眼球近的）
      let best = w.flips[0]
      let bestScore = Infinity
      for (const f of w.flips) {
        const tScore = m < f.a ? f.a - m : m > f.b ? m - f.b : 0
        const dScore = Math.abs((f.i - mid) * (S + GAP) - E[ei].pos.x) / rowW
        const sc = tScore * 10 + dScore + hash(ei * 1.1 + f.i * 2.3 + k) * 0.25
        if (sc < bestScore) {
          bestScore = sc
          best = f
        }
      }
      glances[ei].push({ s, e: s + dur, blk: best.i })
    })
  })

  // ── 字幕方块 ──
  const faceTex = (i, f) => {
    const cv = document.createElement('canvas')
    cv.width = 256
    cv.height = 256
    const tex = new THREE.CanvasTexture(cv)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 8
    return { cv, g: cv.getContext('2d', { willReadFrequently: true }), tex, key: '', f }
  }
  const drawFace = (slot, ch, hi) => {
    const k = `${ch}|${hi ? 1 : 0}`
    if (slot.key === k) return
    slot.key = k
    const g = slot.g
    g.setTransform(1, 0, 0, 1, 0, 0)
    // 序号 5 的面（-z）翻到正面时是倒的：画的时候先转 180°
    if (slot.f === 5) {
      g.translate(256, 256)
      g.rotate(Math.PI)
    }
    const base = ch ? block.face : block.blank
    g.fillStyle = base
    g.fillRect(0, 0, 256, 256)
    // 面上一点点陶瓷的明暗（中间亮、边上暗）和细微的纹理
    const rg = g.createRadialGradient(128, 110, 20, 128, 128, 190)
    rg.addColorStop(0, 'rgba(255,255,255,0.18)')
    rg.addColorStop(1, 'rgba(0,0,0,0.16)')
    g.fillStyle = rg
    g.fillRect(0, 0, 256, 256)
    if (ch) {
      g.font = `900 176px ${font}`
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillStyle = hi ? theme.accent : block.ink
      g.fillText(ch, 128, 140)
    } else {
      // 空白面：中间一个浅浅的凹点
      g.fillStyle = 'rgba(0,0,0,0.09)'
      g.beginPath()
      g.arc(128, 128, 9, 0, TAU)
      g.fill()
    }
    slot.tex.needsUpdate = true
  }
  const blockGeo = new RoundedBoxGeometry(S, S, S, 4, 0.07)
  const sideMat = new THREE.MeshStandardMaterial({ color: block.edge, roughness: block.roughness, metalness: block.metalness })
  const blocks = []
  for (let i = 0; i < N; i++) {
    const faces = {}
    const mats = [sideMat, sideMat]
    for (const f of [2, 3, 4, 5]) {
      faces[f] = faceTex(i, f)
      drawFace(faces[f], '', false)
    }
    // 字面带一点自发光（同一张图）：不管镜头摇到哪、灯从哪边打，字都读得清
    for (const f of [2, 3, 4, 5]) mats[f] = new THREE.MeshStandardMaterial({ map: faces[f].tex, emissiveMap: faces[f].tex, emissive: 0xffffff, emissiveIntensity: 0.22, roughness: block.roughness, metalness: block.metalness })
    const mesh = new THREE.Mesh(blockGeo, mats)
    mesh.position.copy(blockPos(i))
    scene.add(mesh)
    blocks.push({ mesh, faces })
  }

  // 不加泛光、不走后期合成：直接渲染（带 MSAA），画面干净通透
  // 暗角
  const ui = typeof opts.ui === 'string' ? document.querySelector(opts.ui) : opts.ui
  if (ui && theme.vignette > 0) {
    const v = document.createElement('div')
    v.style.cssText = `position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at 50% 50%, rgba(0,0,0,0) 45%, rgba(0,0,0,${theme.vignette}) 100%)`
    ui.appendChild(v)
  }

  // ── 声音 ──
  if (opts.sfx !== false) {
    MG.sfx('tension', { at: 0.2, gain: -20 })
    windows.forEach((w) => MG.sfx('toggle', { at: w.ws + 0.02, gain: -15 }))
  }

  // ── 每帧 ──
  const camPos = new THREE.Vector3()
  const look = new THREE.Vector3()
  const tmp = new THREE.Vector3()
  const wander = new THREE.Vector3()
  const toBlk = new THREE.Vector3()
  const basisU = new THREE.Vector3()
  const basisV = new THREE.Vector3()
  const UP = new THREE.Vector3(0, 1, 0)

  /** 眼球 e 的第 k 个「乱看」方向：围着 home 偏一个角度，三成的时候看镜头 */
  const wanderDir = (e, i, k, out) => {
    if (hash(i * 5.5 + k * 9.7) < 0.3) return out.copy(camPos).sub(e.pos).normalize()
    basisU.crossVectors(e.home, UP).normalize()
    basisV.crossVectors(basisU, e.home).normalize()
    const yaw = (hash(i * 7.1 + k * 3.9) - 0.5) * 1.1
    const pit = (hash(i * 2.9 + k * 6.3) - 0.5) * 0.8
    return out.copy(e.home).addScaledVector(basisU, Math.tan(yaw)).addScaledVector(basisV, Math.tan(pit)).normalize()
  }
  const dirA = new THREE.Vector3()
  const dirB = new THREE.Vector3()

  let disposed = false
  MG.onRender((t) => {
    if (disposed) return
    // 镜头：几组很慢的正弦叠起来（左右 + 前后推拉为主，上下、侧倾很轻）
    const sw = swayAmt
    const ox = (Math.sin((TAU * t) / 9.4) * 0.75 + Math.sin((TAU * t) / 5.1 + 1.3) * 0.25) * rowW * 0.085 * sw
    const oz = (Math.sin((TAU * t) / 12.6 + 0.7) * 0.7 + Math.sin((TAU * t) / 6.7 + 2.1) * 0.3) * Dz * 0.075 * sw
    const oy = Math.sin((TAU * t) / 8.3 + 0.4) * rowW * 0.018 * sw
    camPos.set(ox, oy, Dz + oz)
    look.set(ox * 0.18, oy * 0.3, 0)
    camera.position.copy(camPos)
    camera.up.set(0, 1, 0)
    camera.lookAt(look)
    camera.rotateZ(Math.sin((TAU * t) / 10.7 + 0.9) * 0.012 * sw)
    camera.updateMatrixWorld()

    // 方块
    for (let i = 0; i < N; i++) {
      const st = states[i]
      let k = 0
      while (k + 1 < st.length && st[k + 1].at <= t) k++
      const nxt = st[k + 1]
      // 正在翻：k → k+1
      const flipping = k > 0 && t < st[k].at + flipSec
      const fromK = flipping ? k - 1 : k
      const p = flipping ? flipEase((t - st[k].at) / flipSec) : 0
      const b = blocks[i]
      b.mesh.rotation.x = -(fromK + p) * (Math.PI / 2)
      // 翻的时候稍微往前凸一点（像被顶起来）
      b.mesh.position.z = flipping ? Math.sin(c01((t - st[k].at) / flipSec) * Math.PI) * 0.22 : 0
      const fa = FACE_SEQ[fromK % 4]
      drawFace(b.faces[fa], st[fromK].ch, st[fromK].hi)
      if (flipping) {
        const fb = FACE_SEQ[k % 4]
        drawFace(b.faces[fb], st[k].ch, st[k].hi)
      } else if (nxt) {
        // 下一面提前画好（翻起来的第一帧就有字）
        drawFace(b.faces[FACE_SEQ[(k + 1) % 4]], nxt.ch, nxt.hi)
      }
    }

    // 眼球
    for (let i = 0; i < NE; i++) {
      const e = E[i]
      // 乱看：按自己的节奏分段，每段开头 0.12 秒扫过去
      const u = (t + e.phase) / e.period
      const k = Math.floor(u)
      const into = (u - k) * e.period
      wanderDir(e, i, k - 1, dirA)
      wanderDir(e, i, k, dirB)
      const w0 = t < 1.6 ? 0 : 1
      wander.copy(dirA).lerp(dirB, sacc(into / 0.12)).normalize()
      // 开场：先都看着自己的 home，1.6 秒内陆续转向镜头再开始乱看
      if (w0 === 0) {
        tmp.copy(camPos).sub(e.pos).normalize()
        wander.copy(e.home).lerp(tmp, smooth((t - 0.3 - hash(i * 4.4) * 0.8) / 0.5)).normalize()
      }
      // 微抖
      wander.x += Math.sin(t * 7.3 + i) * 0.006
      wander.y += Math.cos(t * 6.1 + i * 1.7) * 0.006
      wander.normalize()
      // 盯方块
      let gw = 0
      let blk = -1
      let constrict = 0
      for (const g of glances[i]) {
        if (t < g.s - 0.02) break
        const ramp = Math.min(0.12, (g.e - g.s) * 0.3)
        const inW = sacc((t - g.s) / ramp) * (1 - sacc((t - g.e) / ramp))
        if (inW > gw) {
          gw = inW
          blk = g.blk
        }
        // 盯的时候瞳孔缩，盯完 0.8 秒慢慢放回来
        const c = t < g.e ? smooth((t - g.s) / 0.18) : 1 - smooth((t - g.e) / 0.8)
        constrict = Math.max(constrict, c)
      }
      if (blk >= 0 && gw > 0) {
        toBlk.copy(blocks[blk].mesh.position).sub(e.pos).normalize()
        wander.lerp(toBlk, gw).normalize()
      }
      // 瞳孔：慢呼吸 + 偶尔放大 + 盯的时候缩
      const dil = Math.max(0, Math.sin(t * 0.37 + i * 1.9)) ** 6 * 0.18
      const pupil = e.pupil0 * (1 + Math.sin(t * e.breath + i) * 0.08 + dil) * (1 - constrict * 0.32)
      eyes.set(i, e.pos, wander, e.r, pupil, e.roll)
    }
    eyes.commit()
    renderer.render(scene, camera)
  })

  function dispose() {
    if (disposed) return
    disposed = true
    window.removeEventListener('pagehide', dispose)
    const resources = new Set(Object.values(eyes.textures))
    scene.traverse(obj => {
      if (obj.geometry) resources.add(obj.geometry)
      if (obj.isInstancedMesh) resources.add(obj)
      for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material]) {
        if (!mat) continue
        resources.add(mat)
        for (const value of Object.values(mat)) if (value?.isTexture) resources.add(value)
      }
    })
    scene.environment = null
    for (const resource of resources) resource?.dispose?.()
    environment.dispose()
    renderer.dispose()
  }
  window.addEventListener('pagehide', dispose, { once: true })
  return { THREE, scene, camera, renderer, eyes, blocks, windows, glances, eyeCount: NE, dispose }
}
