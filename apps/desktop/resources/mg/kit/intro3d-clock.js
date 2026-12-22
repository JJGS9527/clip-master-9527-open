/**
 * intro3d-clock.js —— 时钟剪辑（make_clock_scene，shared/clockType.ts）：真三维挂钟 / 老式拨号转轮放在纸、布、木头、大理石上，
 * 方向光软阴影 + 环境反射，镜头在钟面上方（正对或斜拍），推、拉、平移、跟着秒针 / 转轮转。
 *
 * 四组动作在 intro3d-clock-acts.js（sweep 扫盘外环 / numbers 数字换图 / face 表盘换画 / dial 拨轮），零件在 intro3d-clock-parts.js。
 * 这里统一做：场景、灯、背景、镜头（导演给的 rig → 透视相机）、结尾铺满（最后那张从它在画面里的位置长到整屏，再交给不受光的整屏平面，
 * 最后几帧是素材原样整屏，接下一段不跳）。
 */
import * as THREE from 'three'
import * as K from './intro3d-kit.js'
import * as P from './intro3d-clock-parts.js'
import { ACTS } from './intro3d-clock-acts.js'

export async function buildClock(ctx) {
  const { A, plan, media, seed, env, fov, D, renderer } = ctx
  const cfg = ctx.cfg
  const seq = ACTS[cfg.seq] ? String(cfg.seq) : 'sweep'
  const total = Number(plan.total) || 6
  const marks = Array.isArray(plan.marks) && plan.marks.length ? plan.marks : [{ at: 0.5, end: 1.2, hold: Math.max(1.4, total - 1.4), media: 0, kind: 'face', slot: 0 }]
  const B = plan.beats || {}
  const full = cfg.finale !== 'hold'
  const fin0 = B.finale || { at: Math.max(0, total - 1.3), end: Math.max(0, total - 0.12) }
  const fin = B.spread && B.spread.end > B.spread.at ? B.spread : fin0
  renderer.localClippingEnabled = true

  // 表盘上的数字要等字体到了再画
  try {
    if (document.fonts && typeof document.fonts.load === 'function') {
      await document.fonts.load(K.fontCss('sans', 80, 800), '0123456789')
      await document.fonts.load(K.fontCss('serif', 80, 700), 'XIVLMDC')
    }
  } catch (err) {
    ctx.warn('表盘字体没加载出来，用了系统字体')
  }

  const look = seq === 'dial' ? null : P.lookOf(cfg.clock)
  // 停在钟上的结尾：标题落在背景上，浅色背景上默认的米白字看不见，没指定颜色就换深色
  const userTitleColor = ctx.P && ctx.P.colors && typeof ctx.P.colors.title === 'string'
  if (!full && !userTitleColor && !P.darkBg(cfg.bg)) ctx.colors.title = '#1f1c18'
  ctx.titleMode = 'rise'
  ctx.titleFont = look && look.serif ? 'serif' : 'bold'
  ctx.titlePos = 'lower'

  const scene = new THREE.Scene()
  scene.environment = env
  scene.environmentIntensity = 0.45
  scene.background = new THREE.Color('#0d0d0d')
  const camera = new THREE.PerspectiveCamera(fov, A, 0.02, 120)
  scene.add(camera)

  // 光：左上前方一盏主光（软阴影落在右下）+ 天光
  const dark = P.darkBg(cfg.bg)
  const key = new THREE.DirectionalLight('#fff4e6', dark ? 2.4 : 2.05)
  key.position.set(-3.2, 4.2, 7)
  key.target.position.set(0, 0, 0)
  key.castShadow = true
  key.shadow.mapSize.set(4096, 4096)
  const ext = seq === 'sweep' ? 3.6 : 2
  const sc = key.shadow.camera
  sc.left = -ext
  sc.right = ext
  sc.top = ext
  sc.bottom = -ext
  sc.near = 0.5
  sc.far = 24
  key.shadow.bias = -0.0002
  key.shadow.normalBias = 0.004
  scene.add(key, key.target)
  scene.add(new THREE.HemisphereLight('#fffaf0', '#2a2622', dark ? 0.62 : 0.46))
  scene.add(P.backdrop(cfg.bg, seed))

  const J = { THREE, K, P, scene, A, D, fov, cfg, plan, marks, B, total, fin, full, media, seed, renderer, camera, warn: ctx.warn }
  const dir = ACTS[seq](J)

  // ── 镜头：rig（看的点 x, y；s = 那一层画面半高；roll 画面转角；tilt 斜拍；az 斜拍方位）→ 相机 ──
  const zRef = seq === 'dial' ? 0.1 : P.GEO.ZF
  function place(r) {
    const dist = D * r.s
    const cr = Math.cos(r.roll)
    const sr = Math.sin(r.roll)
    const upX = -sr
    const upY = cr
    const ca = Math.cos(r.az || 0)
    const sa = Math.sin(r.az || 0)
    // 斜拍：相机往画面下方那边挪（az 再绕一下），看过去像从桌子前面看
    const dx = -upX * ca + cr * sa
    const dy = -upY * ca + sr * sa
    const st = Math.sin(r.tilt || 0)
    const ct = Math.cos(r.tilt || 0)
    camera.position.set(r.x + dx * st * dist, r.y + dy * st * dist, zRef + ct * dist)
    camera.up.set(upX, upY, 0)
    camera.lookAt(r.x, r.y, zRef)
    camera.updateMatrixWorld()
  }

  // ── 结尾交接 ──
  const F = dir.final || { kind: 'none' }
  const hH = 2 * Math.tan((fov * Math.PI) / 360)
  let hand = null
  let spread = null
  if (full && F.m) {
    hand = K.fullscreenPlane(hH * A, hH, K.mediaTex(F.m, A))
    hand.position.set(0, 0, -1)
    hand.material.depthTest = false
    camera.add(hand)
  }
  if (full && F.kind === 'rect' && F.m) {
    spread = P.basicMedia(F.m, 0.2, 0.2, 0.02)
    spread.mesh.position.set(0, 0, -1)
    spread.mesh.visible = false
    camera.add(spread.mesh)
  }
  const tmpV = new THREE.Vector3()
  const tmpU = new THREE.Vector3()
  const wrap = (a) => {
    let v = (a + Math.PI) % (Math.PI * 2)
    if (v < 0) v += Math.PI * 2
    return v - Math.PI
  }

  function update(t) {
    dir.update(t)
    place(dir.rig(t))
    let endK = 0
    if (full && t >= fin.at) {
      const k = K.seg(t, fin.at, fin.end)
      if (spread) {
        // 最后那张：先算它此刻在画面里的位置 / 大小 / 转角（投到相机前 1 个单位那一层），再一路长到整屏、转正、圆角收掉
        const it = F.item()
        tmpV.copy(it.center).applyMatrix4(camera.matrixWorldInverse)
        const depth = Math.max(0.05, -tmpV.z)
        tmpU.set(Math.cos(it.up), Math.sin(it.up), 0).transformDirection(camera.matrixWorldInverse)
        const rot = wrap(Math.atan2(tmpU.y, tmpU.x) - Math.PI / 2)
        const e = K.easeInOut(K.seg(k, 0, 0.86))
        spread.mesh.visible = true
        spread.set(K.lerp(it.w / depth, hH * A, e), K.lerp(it.h / depth, hH, e), K.lerp(it.r / depth, 0, e))
        spread.mesh.position.set(K.lerp(tmpV.x / depth, 0, e), K.lerp(tmpV.y / depth, 0, e), -1)
        spread.mesh.rotation.z = K.lerp(rot, 0, e)
      }
      if (hand) {
        hand.material.opacity = K.easeInOut(K.seg(k, 0.86, 1))
        hand.visible = hand.material.opacity > 0.001
      }
      endK = K.seg(k, 0.5, 1)
    } else {
      if (spread) spread.mesh.visible = false
      if (hand) {
        hand.material.opacity = 0
        hand.visible = false
      }
    }
    const extra = typeof dir.fx === 'function' ? dir.fx(t) || {} : {}
    return Object.assign({ vignette: 0.4 * (1 - endK), grain: 0.014 * (1 - endK) }, extra)
  }

  return { scene, camera, update, fadeIn: cfg.open !== 'cut' }
}
