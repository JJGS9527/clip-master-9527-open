/**
 * MGKit.spacephone3d —— 太空手机（三维动效 风格14 / 15）的导演。
 *
 *   <canvas id="gl"></canvas>
 *   <script type="module">
 *     import { createSpacePhone } from 'kb-mg://lib/mg/kit/spacephone/spacephone3d.js'
 *     await createSpacePhone({ canvas: '#gl', ...MG.params })
 *   </script>
 *
 * 整条片子是一个连续的时间轴（绝对秒 T），分三段渲成三个（或更多）MG 场景，每段只是 T 的一截（参数 t0 = 这段从 T 几秒开始）：
 *   part 'intro'（T = 0 → mainAt）：
 *     ① 地球在宇宙里慢慢转（白天那面朝着太阳，夜面城市灯光）
 *     ② 左边的黑暗里漂过来一颗月面质感的星球，阳光从一侧扫过来，露出眼窝和一道咧开的笑
 *     ③ 它张开满是尖牙的嘴扑过去，把地球吞了，咔地合上、嚼几下，碎石从嘴边喷出来
 *     ④ 星球转过脸来咧嘴笑着；镜头穿过一片漂浮的碎石
 *     ⑤ 碎石之间什么也看不见 —— 镜头一点点推近 / 拉长焦，找到一部在失重里慢慢翻转的手机
 *     ⑥ 手机屏幕闪了一下，亮起：「9527 星际新闻」，新家园「9527 星」，标题条，对讲机一样的播报（配音在时间线上）
 *     ⑦ 镜头飞到手机正面、跟着手机一起转；新闻刚好播完
 *   part 'main'（T = mainAt → mainEnd，可以切成几段）：镜头锁在手机正面，手机屏幕黑着（正片由时间线叠在屏幕的位置上），
 *     世界跟着手机慢慢转：星空绕着手机转，吃掉地球的那颗星球一直在旁边，时不时转进画面
 *   part 'outro'（T = mainEnd → end）：屏幕熄灭，镜头往后退回碎石带，淡出
 *
 * 参数：
 *   part、t0（这一段从绝对秒几开始）
 *   plan     { newsAt, voiceAt, voiceEnd, flyAt, syncAt, mainAt, mainEnd, end }（绝对秒；shared/spacePhone.ts 的 spPlan 算的）
 *   screen   正片屏幕占画面的比例（短边方向，默认 0.62；和时间线上正片那层的缩放一致）
 *   fov      锁定镜头的竖直视角（默认 30）
 *   news     { headline, channel, subs:[{t0,t1,text}]（相对 voiceAt）, ticker, stardate }
 *   film     胶片强度 0–1（默认 0.5）
 *   sfx      false = 不登记音效
 * 横竖屏按画布比例：横屏手机横着拿（屏幕 16:9），竖屏竖着拿（9:16）。
 */
import * as THREE from 'three'
import { TAU, clamp, c01, lerp, smooth, smoother, easeOut, easeIn, hash, FONTS } from '../dicelife/common.js'
import { TEX, loadTex, createSky, createEarth, createEater } from './planets.js'
import { createPhone, PHONE } from './phone.js'
import { createDebris, createSpray } from './debris.js'
import { createFilm } from './film.js'
import { createNews } from './news.js'

/** 和 shared/spacePhone.ts 一致 */
const S = 0.01
const PE = new THREE.Vector3(-4.2, 1.1, -15.5)
const EE = new THREE.Vector3(2.2, 0.3, -13.9)
const ER = 3.2
const SUN = new THREE.Vector3(0.75, 0.35, 0.55).normalize()

export function defaultPlan(voiceDur = 11, mainDur = 20) {
  const newsAt = 29.6
  const voiceAt = 30.3
  const voiceEnd = voiceAt + voiceDur
  const mainAt = Math.max(voiceEnd + 0.8, 37.5)
  const syncAt = mainAt - 0.5
  const flyAt = syncAt - 4.5
  const mainEnd = mainAt + mainDur
  return { newsAt, voiceAt, voiceEnd, flyAt, syncAt, mainAt, mainEnd, end: mainEnd + 3 }
}

export async function createSpacePhone(opts = {}) {
  const { width: W, height: H, duration: DUR } = MG.config
  const landscape = W >= H
  const part = ['intro', 'main', 'outro'].includes(opts.part) ? opts.part : 'intro'
  const t0 = Number(opts.t0) || 0
  const plan = { ...defaultPlan(), ...(opts.plan || {}) }
  const screenFrac = clamp(Number(opts.screen) || 0.62, 0.3, 0.95)
  const fovLock = clamp(Number(opts.fov) || 30, 15, 60)
  const sfxOn = opts.sfx !== false
  const news = opts.news || {}

  const fontsReady = Promise.all([document.fonts.load(`900 40px ${FONTS.sans}`), document.fonts.load(`700 40px ${FONTS.sans}`), document.fonts.load(`900 40px ${FONTS.serif}`)]).catch(() => null).then(() => document.fonts.ready)
  MG.delay(fontsReady)
  await fontsReady
  const canvas = typeof opts.canvas === 'string' ? document.querySelector(opts.canvas) : opts.canvas
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
  renderer.setPixelRatio(1)
  renderer.setSize(W, H, false)
  renderer.autoClear = false
  renderer.toneMapping = THREE.NoToneMapping
  const film = createFilm(THREE, renderer, W, H, { strength: opts.film === undefined ? 0.5 : clamp(Number(opts.film) || 0, 0, 1) })

  const [starsTex, moonTex] = await Promise.all([loadTex(THREE, TEX + 'planets/stars.jpg'), loadTex(THREE, TEX + 'planets/moon.jpg')])
  // ── 远处：星空、地球、吃地球的星球、碎石带 ──
  const bg = new THREE.Scene()
  const sky = createSky(THREE, starsTex)
  bg.add(sky.group)
  const earth = await createEarth(THREE, { R: 1 })
  earth.sunDir.copy(SUN)
  bg.add(earth.group)
  const eater = await createEater(THREE, { R: ER })
  eater.sunDir.copy(SUN)
  bg.add(eater.group)
  const sunBg = new THREE.DirectionalLight('#fff4e6', 2.8)
  sunBg.position.copy(SUN).multiplyScalar(100)
  bg.add(sunBg)
  bg.add(new THREE.AmbientLight('#8fa6c8', 0.025))
  const field = createDebris(THREE, { count: 1100, center: new THREE.Vector3(0, 0, 0), radius: 3.2, minR: 0.16, size: [0.003, 0.075], flat: 0.55, seed: 2, map: moonTex })
  bg.add(field.group)
  const spray = createSpray(THREE, { map: moonTex })
  bg.add(spray.mesh)
  // ── 近处：手机、小碎石（单独一层，近裁剪面很小）──
  const fg = new THREE.Scene()
  const pmrem = new THREE.PMREMGenerator(renderer)
  const envScene = new THREE.Scene()
  envScene.background = new THREE.Color('#010103')
  {
    const sunPanel = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff1dc').multiplyScalar(14), side: THREE.DoubleSide }))
    sunPanel.position.copy(SUN).multiplyScalar(20)
    sunPanel.lookAt(0, 0, 0)
    envScene.add(sunPanel)
    const moonPanel = new THREE.Mesh(new THREE.SphereGeometry(3, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color('#9b968c').multiplyScalar(0.5) }))
    moonPanel.position.copy(PE).normalize().multiplyScalar(18)
    envScene.add(moonPanel)
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshBasicMaterial({ color: new THREE.Color('#1a2433').multiplyScalar(0.25), side: THREE.DoubleSide }))
    floor.position.y = -12
    floor.rotation.x = Math.PI / 2
    envScene.add(floor)
  }
  const env = pmrem.fromScene(envScene, 0.02).texture
  const phone = createPhone(THREE, { landscape, scale: S, envMap: env })
  phone.screenMat.uniforms.sunDir.value.copy(SUN)
  fg.add(phone.group)
  const sunFg = new THREE.DirectionalLight('#fff4e6', 3.2)
  sunFg.position.copy(SUN).multiplyScalar(10)
  fg.add(sunFg)
  fg.add(new THREE.HemisphereLight('#7d8fb0', '#0b0d12', 0.06))
  // 那颗星球反射过来的一点「月光」：手机边框在暗面也勾得出轮廓
  const moonFg = new THREE.DirectionalLight('#cfc8bc', 0.55)
  moonFg.position.copy(PE).normalize().multiplyScalar(10)
  fg.add(moonFg)
  // 跟着镜头的一盏轮廓光（左上偏后）：锁在正面时手机的圆边一直勾得出来，不至于只剩一块发光的屏幕
  const kick = new THREE.DirectionalLight('#dfe6f2', 2.2)
  const kick2 = new THREE.DirectionalLight('#f2e4d2', 1.3)
  fg.add(kick, kick.target, kick2, kick2.target)
  const pebbles = createDebris(THREE, { count: 180, center: new THREE.Vector3(0, 0, 0), radius: 0.32, minR: 0.06, size: [0.0004, 0.0045], flat: 0.8, seed: 7, map: moonTex, kinds: 3, detail: 1 })
  fg.add(pebbles.group)
  // 屏幕上的新闻
  const newsAt = plan.newsAt
  const voiceAt = plan.voiceAt
  let newsOn = null
  if (part === 'intro') {
    newsOn = createNews(THREE, renderer, {
      landscape,
      headline: news.headline || '人类全员抵达新家园 9527 星',
      channel: news.channel || '9527 星际新闻',
      subs: (news.subs || []).map((s) => ({ t0: s.t0 + (voiceAt - newsAt), t1: s.t1 + (voiceAt - newsAt), text: s.text })),
      ticker: news.ticker || '',
      stardate: news.stardate || '星历 3127.05.20',
      starsTex
    })
    phone.screenMat.uniforms.map.value = newsOn.texture
    phone.screenMat.uniforms.hasMap.value = 1
  }

  const camBg = new THREE.PerspectiveCamera(32, W / H, 0.004, 9000)
  const camFg = new THREE.PerspectiveCamera(32, W / H, 0.00008, 1.5)

  // ── 手机的姿态：到 syncAt 时正好是「正面对着镜头、吃地球的星球在画面左上方 22°」，之前在翻转，之后绕屏幕法线慢慢转 ──
  const dirE = PE.clone().normalize()
  const worldUp = new THREE.Vector3(0, 1, 0)
  const r0 = new THREE.Vector3().crossVectors(dirE, worldUp).normalize()
  const u0 = new THREE.Vector3().crossVectors(r0, dirE).normalize()
  const offDir = r0.clone().multiplyScalar(-0.9).addScaledVector(u0, 0.45).normalize()
  const OFF = (22 * Math.PI) / 180
  const viewF = dirE.clone().multiplyScalar(Math.cos(OFF)).addScaledVector(offDir, -Math.sin(OFF)).normalize()
  const zAx = viewF.clone().negate()
  const upP = worldUp.clone().addScaledVector(zAx, -worldUp.dot(zAx)).normalize()
  let xAx, yAx
  if (landscape) {
    xAx = upP.clone().negate()
    yAx = new THREE.Vector3().crossVectors(zAx, xAx)
  } else {
    yAx = upP.clone()
    xAx = new THREE.Vector3().crossVectors(yAx, zAx)
  }
  const qSync = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAx, yAx, zAx))
  const A1 = new THREE.Vector3(0.62, 0.7, 0.35).normalize()
  const W1 = 0.42
  const ZL = new THREE.Vector3(0, 0, 1)
  const WR = (2.5 * Math.PI) / 180
  const DR = 4
  const qa = new THREE.Quaternion()
  const qb = new THREE.Quaternion()
  function phoneQuat(T, out) {
    const { flyAt: F, syncAt: Ts } = plan
    const D = Math.max(0.5, Ts - F)
    let th1 = 0
    if (T < Ts) {
      if (T <= F) th1 = -W1 * (F - T + D / 2)
      else {
        const u = (T - F) / D
        th1 = -W1 * D * (0.5 - u + u * u * u - (u * u * u * u) / 2)
      }
    }
    let thr = 0
    if (T > Ts) {
      if (T >= Ts + DR) thr = WR * (T - Ts - DR / 2)
      else {
        const u = (T - Ts) / DR
        thr = WR * DR * (u * u * u - (u * u * u * u) / 2)
      }
    }
    qa.setFromAxisAngle(A1, th1)
    qb.setFromAxisAngle(ZL, thr)
    return out.copy(qSync).multiply(qa).multiply(qb)
  }
  const dLock = ((landscape ? PHONE.sw : PHONE.sh) * S) / (2 * screenFrac * Math.tan((fovLock * Math.PI) / 360))
  const upLocal = landscape ? new THREE.Vector3(-1, 0, 0) : new THREE.Vector3(0, 1, 0)

  // ── 吃地球的星球、地球的动作 ──
  const PA = PE.clone().add(new THREE.Vector3(-9, 2.6, -13))
  const lunge = EE.clone().sub(PE).normalize()
  function eaterPos(T, out) {
    if (T < 7) return out.copy(PA)
    if (T < 13) return out.lerpVectors(PA, PE, easeOut((T - 7) / 6, 2.4))
    out.copy(PE)
    const k = T < 16.4 ? smooth((T - 14) / 2.2) : 1 - smoother((T - 16.6) / 3)
    return out.addScaledVector(lunge, 1.5 * k)
  }
  function openAt(T) {
    if (T < 13) return 0
    if (T < 14.8) return smoother((T - 13) / 1.8)
    if (T < 16.45) return 1
    if (T < 16.75) return 1 - easeIn((T - 16.45) / 0.3, 2)
    if (T < 19.2) return 0.17 * Math.abs(Math.sin((T - 16.75) * Math.PI * 1.25)) * (1 - c01((T - 18.6) / 0.6))
    if (T < 21.5) return 0.5 * smoother((T - 19.4) / 2)
    return 0.5 + 0.03 * Math.sin(T * 0.9)
  }
  const faceTarget = new THREE.Vector3()
  const tmp = new THREE.Vector3()
  const tmp2 = new THREE.Vector3()
  const q1 = new THREE.Quaternion()
  const q2 = new THREE.Quaternion()
  function updateWorld(T, camPos) {
    eaterPos(T, eater.group.position)
    // 脸：吃之前半朝地球、半朝镜头（看得见这张脸），吃完慢慢转过来朝着手机
    const turn = smoother((T - 19.4) / 2.6)
    tmp.copy(EE).sub(eater.group.position).normalize()
    tmp.lerp(tmp2.copy(camPos).sub(eater.group.position).normalize(), T < 14.6 ? 0.5 : 0.5 * (1 - smoother((T - 14.6) / 1.2)))
    tmp2.copy(eater.group.position).negate().normalize()
    faceTarget.copy(tmp).normalize().lerp(tmp2, turn).normalize().add(eater.group.position)
    eater.group.lookAt(faceTarget)
    eater.group.rotateZ(-0.08 + Math.sin(T * 0.13) * 0.03)
    eater.group.updateMatrixWorld(true)
    const open = openAt(T)
    eater.update(open)
    const rv = smooth((T - 8.2) / 4.6)
    eater.setShadow(SUN, eater.group.position.dot(SUN) + ER * (1.35 - 2.9 * rv), ER * 0.28)
    // 地球：被吸进嘴里
    if (T < 16.9) {
      earth.group.visible = true
      const mw = eater.body.localToWorld(eater.mouthLocal(Math.max(open, 0.6), 0.42))
      const k = smoother((T - 14.2) / 2.2)
      earth.group.position.lerpVectors(EE, mw, k)
      earth.group.scale.setScalar(1 - 0.12 * k)
      earth.update(T, { dark: smooth((k - 0.55) / 0.45) * 0.97 })
    } else earth.group.visible = false
    // 咬下去喷出来的碎块
    const mouthW = eater.body.localToWorld(eater.mouthLocal(0.5, -0.05))
    const out = mouthW.clone().sub(eater.group.position).normalize()
    spray.update(T, 16.72, mouthW, out, 1.05, 1.4)
    field.update(T)
    pebbles.update(T)
    phoneQuat(T, phone.group.quaternion)
    sky.group.position.set(0, 0, 0)
  }

  // ── 镜头 ──
  const mid = EE.clone().lerp(PE, 0.5)
  const PS = new THREE.Vector3(0.55, 0.22, 2.3)
  /**
   * 竖屏的镜头另排：画面窄，横着排开的地球和星球装不下。
   *   地球那几秒：拉远、视角放大，整个地球在画面里；
   *   星球出来到吃掉地球：镜头挪到「星球 → 地球」这条线的延长线上（地球后面、偏高），往下看 ——
   *   近处的地球落在画面下半，远处的星球在上半压过来，它看着地球也就正对着镜头，张嘴、吞下去都是全景，竖着正好装下。
   */
  const dirEP = EE.clone().sub(PE).normalize()
  const behind = (d, lift) => EE.clone().addScaledVector(dirEP, d).add(new THREE.Vector3(0, lift, 0))
  const KP = [
    { T: 0, pos: EE.clone().add(new THREE.Vector3(-1.0, 0.55, 6.4)), look: EE.clone(), fov: 44 },
    { T: 6.2, pos: EE.clone().add(new THREE.Vector3(-0.8, 0.45, 5.9)), look: EE.clone(), fov: 44 },
    { T: 10.2, pos: behind(10.4, 4.6), look: EE.clone().lerp(PE, 0.5).add(new THREE.Vector3(0, 0.6, 0)), fov: 56 },
    { T: 13.2, pos: behind(9.4, 4.0), look: EE.clone().lerp(PE, 0.5).add(new THREE.Vector3(0, 0.5, 0)), fov: 56 },
    { T: 16.6, pos: behind(8.2, 3.2), look: EE.clone().lerp(PE, 0.68).add(new THREE.Vector3(0, 0.3, 0)), fov: 54 },
    { T: 19.6, pos: behind(9.2, 2.4), look: PE.clone(), fov: 52 },
    { T: 23.6, pos: new THREE.Vector3(0.55, 0.22, 2.3), look: new THREE.Vector3(0.12, 0.05, 0), fov: 40 }
  ]
  const KL = [
    { T: 0, pos: EE.clone().add(new THREE.Vector3(-1.75, 0.75, 4.3)), look: EE.clone().add(new THREE.Vector3(0.15, 0, 0)), fov: 30 },
    { T: 6.2, pos: EE.clone().add(new THREE.Vector3(-1.35, 0.55, 3.85)), look: EE.clone().add(new THREE.Vector3(0.1, 0, 0)), fov: 30 },
    { T: 10.2, pos: EE.clone().add(new THREE.Vector3(2.6, 1.2, 10.6)), look: EE.clone().lerp(PE, 0.42), fov: 33 },
    { T: 13.2, pos: mid.clone().add(new THREE.Vector3(2.4, 0.9, 8.8)), look: mid.clone(), fov: 33 },
    { T: 16.6, pos: mid.clone().add(new THREE.Vector3(1.5, 0.55, 7.0)), look: mid.clone().lerp(PE, 0.35), fov: 32 },
    { T: 19.6, pos: mid.clone().add(new THREE.Vector3(2.2, 0.8, 7.8)), look: PE.clone(), fov: 32 },
    { T: 23.6, pos: PS.clone(), look: new THREE.Vector3(0.12, 0.05, 0), fov: 34 }
  ]
  const K = landscape ? KL : KP
  function keyCam(T) {
    let i = 0
    while (i < K.length - 2 && T > K[i + 1].T) i++
    const a = K[i]
    const b = K[i + 1]
    const u = smoother(c01((T - a.T) / (b.T - a.T)))
    // 第 5 → 6 段是飞过碎石带：位置走一段弧线（往上拱一点）
    const pos = new THREE.Vector3().lerpVectors(a.pos, b.pos, u)
    if (i === K.length - 2) pos.y += Math.sin(u * Math.PI) * 1.2
    // 竖屏画面窄：飞向碎石带那一段先一直看着星球，过半才转向手机那边（不然中间几秒什么也拍不到）
    const lu = c01((T - a.T) / (b.T - a.T))
    const look = new THREE.Vector3().lerpVectors(a.look, b.look, !landscape && i === K.length - 2 ? smoother(c01((lu - 0.45) / 0.55)) : smooth(lu * 1.15))
    return { pos, look, up: worldUp.clone(), fov: lerp(a.fov, b.fov, u) }
  }
  const qPh = new THREE.Quaternion()
  /** 手机坐标里的一个机位 → 世界 */
  function phoneLocalPose(T, localPos, lookLocal, upL) {
    phoneQuat(T, qPh)
    return { pos: localPos.clone().applyQuaternion(qPh), look: lookLocal.clone().applyQuaternion(qPh), up: upL.clone().applyQuaternion(qPh) }
  }
  function searchCam(T) {
    // 23.6 → 29.6：先在碎石里四处看（目标偏一点），慢慢对准手机，长焦推近；27.6 起往前推、视角放回来（看清手机在翻）
    const u = c01((T - 23.6) / 4.0)
    const z = smoother(u)
    const look = new THREE.Vector3(0.12, 0.05, 0).lerp(new THREE.Vector3(0, 0, 0), smoother(c01((T - 24.2) / 2.4)))
    look.x += Math.sin(T * 1.7) * 0.004 * (1 - z)
    const d0 = PS.length()
    const v = c01((T - 27.6) / 2.0)
    const dist = lerp(lerp(d0, 0.95, z), 0.046, smoother(v))
    const fov = lerp(lerp(landscape ? 34 : 40, landscape ? 4.6 : 6.2, z), landscape ? 30 : 36, smoother(v))
    const dir = PS.clone().normalize()
    // 推近的同时绕一点（看到手机的侧面在翻）
    dir.applyAxisAngle(worldUp, smoother(v) * 0.5)
    const pos = dir.multiplyScalar(dist)
    // 长焦下的手持微晃
    const sh = (1 - smoother(v)) * z * 0.0025
    pos.x += Math.sin(T * 3.1) * sh
    pos.y += Math.sin(T * 2.3 + 1) * sh
    return { pos, look, up: worldUp.clone(), fov }
  }
  function tumbleCam(T) {
    // 绕着翻转的手机慢慢转
    const a = (T - 29.6) * 0.12 + 0.5
    const dir = PS.clone().normalize().applyAxisAngle(worldUp, a)
    dir.y += 0.12
    return { pos: dir.normalize().multiplyScalar(0.046 - Math.min(0.01, (T - 29.6) * 0.0016)), look: new THREE.Vector3(0, 0, 0), up: worldUp.clone(), fov: landscape ? 30 : 36 }
  }
  function lockCam(T, back = 0) {
    const d = lerp(dLock, 0.42, back)
    const p = phoneLocalPose(T, new THREE.Vector3(0, 0, d), new THREE.Vector3(0, 0, 0), upLocal)
    return { ...p, fov: fovLock }
  }
  const qInv = new THREE.Quaternion()
  function camAt(T) {
    const { flyAt: F, syncAt: Ts, mainEnd: Me } = plan
    if (T < 23.6) return keyCam(T)
    if (T < 29.6) return searchCam(T)
    if (T < F) return tumbleCam(T)
    if (T < Ts) {
      // 飞到正面：在手机坐标里插值方向 / 距离 / 上方向（不穿过手机）
      const a = tumbleCam(T)
      const b = lockCam(T)
      phoneQuat(T, qPh)
      qInv.copy(qPh).invert()
      const la = a.pos.clone().applyQuaternion(qInv)
      const ua = a.up.clone().applyQuaternion(qInv)
      const lb = new THREE.Vector3(0, 0, dLock)
      const u = smoother((T - F) / (Ts - F))
      const da = la.length()
      const dirA = la.clone().normalize()
      const dirB = lb.clone().normalize()
      const qd = new THREE.Quaternion().setFromUnitVectors(dirA, dirB)
      const qdu = new THREE.Quaternion().slerp(qd, u)
      const dir = dirA.clone().applyQuaternion(qdu)
      const d = lerp(da, dLock, u)
      const upL = ua.clone().lerp(upLocal, u).normalize()
      const pos = dir.multiplyScalar(d).applyQuaternion(qPh)
      const up = upL.applyQuaternion(qPh)
      return { pos, look: new THREE.Vector3(0, 0, 0), up, fov: lerp(a.fov, b.fov, u) }
    }
    if (T < Me) return lockCam(T)
    return lockCam(T, smoother((T - Me) / 3))
  }
  // 咬下去那一下镜头抖
  function shake(T, pose) {
    const k = Math.exp(-Math.max(0, T - 16.72) * 2.2) * (T > 16.72 ? 1 : 0)
    if (k < 0.002) return pose
    const s = 0.09 * k
    pose.pos.x += Math.sin(T * 61) * s
    pose.pos.y += Math.sin(T * 47 + 1) * s
    return pose
  }

  // ── 声音（只在开场那段登记；绝对秒 = 场景秒，因为开场 t0 = 0）──
  if (sfxOn && part === 'intro') {
    const at = (x) => Math.max(0, x - t0)
    MG.sfx('space-amb', { at: at(0.2), gain: -22 })
    MG.sfx('drone', { at: at(0.4), gain: -18 })
    MG.sfx('tension', { at: at(7.6), gain: -14 })
    MG.sfx('braam', { at: at(12.9), gain: -9 })
    MG.sfx('monster', { at: at(13.5), gain: -11 })
    MG.sfx('whoosh-heavy', { at: at(14.6), gain: -12 })
    MG.sfx('gulp', { at: at(16.25), gain: -6 })
    MG.sfx('explosion-big', { at: at(16.72), gain: -8 })
    MG.sfx('earthquake', { at: at(16.8), gain: -14 })
    for (const x of [17.35, 18.15, 18.9]) MG.sfx('punch-hit', { at: at(x), gain: -16 })
    MG.sfx('whoosh', { at: at(19.9), gain: -14 })
    MG.sfx('space-amb', { at: at(23.4), gain: -20 })
    MG.sfx('zoom', { at: at(24.4), gain: -14 })
    MG.sfx('blink', { at: at(newsAt), gain: -8 })
    MG.sfx('power-up', { at: at(newsAt + 0.05), gain: -18 })
    MG.sfx('click', { at: at(voiceAt - 0.32), gain: -12 })
    MG.sfx('static-noise', { at: at(voiceAt - 0.28), gain: -16 })
    MG.sfx('static-noise', { at: at(plan.voiceEnd + 0.05), gain: -16 })
    MG.sfx('whoosh-soft', { at: at(plan.flyAt + 0.3), gain: -16 })
  }
  if (sfxOn && part === 'outro') {
    MG.sfx('power-down', { at: 0.05, gain: -16 })
    MG.sfx('whoosh-soft', { at: 0.4, gain: -18 })
  }

  MG.onRender((tt) => {
    const T = t0 + tt
    const pose = shake(T, camAt(T))
    updateWorld(T, pose.pos)
    for (const c of [camBg, camFg]) {
      c.position.copy(pose.pos)
      c.up.copy(pose.up)
      c.fov = pose.fov
      c.lookAt(pose.look)
      c.updateProjectionMatrix()
    }
    sky.update(T, camBg, H)
    {
      const r = new THREE.Vector3().subVectors(pose.look, pose.pos).normalize()
      const right = new THREE.Vector3().crossVectors(r, pose.up).normalize()
      // 从手机背后斜着打过来：正面看时机身的圆边一圈亮
      kick.position.copy(pose.look).addScaledVector(pose.up, 0.05).addScaledVector(right, -0.06).addScaledVector(r, 0.035)
      kick.target.position.copy(pose.look)
      kick2.position.copy(pose.look).addScaledVector(pose.up, -0.05).addScaledVector(right, 0.06).addScaledVector(r, 0.035)
      kick2.target.position.copy(pose.look)
    }
    // 屏幕：开场闪一下亮起新闻；正片段黑着（正片在时间线上叠在这里）；结尾黑
    const su = phone.screenMat.uniforms
    su.time.value = T
    if (part === 'intro' && newsOn) {
      newsOn.update(T - newsAt)
      su.on.value = c01((T - newsAt - 0.08) / 0.25) * (1 - c01((T - (plan.mainAt - 0.35)) / 0.3))
      su.flash.value = T > newsAt && T < newsAt + 0.4 ? Math.exp(-(T - newsAt) * 14) * 1.6 : 0
    } else {
      su.on.value = 0
      su.flash.value = 0
    }
    const near = pose.pos.length() < 1.2
    const passes = near ? [[bg, camBg], [fg, camFg]] : [[bg, camBg]]
    const fadeIn = part === 'intro' ? 1 - c01(T / 1.2) : 0
    const fadeOut = part === 'outro' ? c01((T - (plan.end - 1.7)) / 1.5) : 0
    film.render(passes, { time: T, frame: Math.floor(T * 30), fade: Math.max(fadeIn, fadeOut), exposure: 1 })
  })
}
