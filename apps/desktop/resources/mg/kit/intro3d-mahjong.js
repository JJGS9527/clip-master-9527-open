/**
 * intro3d-mahjong.js —— 麻将：台呢上的真麻将牌（一体的牌身：背面一截彩色、其余象牙白，圆角倒角、凹刻花色、覆膜反光、台灯 + 方向光阴影），
 * 桌面（cfg.table）和牌背（cfg.back）都可以是预设名或 #rrggbb 自定义颜色，
 * 镜头在正上方往下看（和桌面 / 牌面平行），只推近、复位、平移，不歪不斜。
 *
 * 动作（cfg.seq）分两个文件：
 * - intro3d-mahjong-solo.js：单牌走格（平移 / 翻滚 / 跳格 / 旋转 / 弹出 / 提起 / 抛起 / 绕圈）、推牌前进、盖章、拖影、一条龙、
 *   翻牌 / 陀螺 / 空翻换面、三张猜牌、圆阵翻牌、碰杠、四风开门；
 * - intro3d-mahjong-array.js：华容道、多米诺、推倒胡、牌阵翻牌（斜着 / 涟漪 / 随机 / 螺旋）、洗牌码牌、落牌雨、牌墙开门、掷骰开局、推牌转场、散牌揭幕。
 *
 * 每个动作返回一个「导演」：update(t) 摆好这一帧所有牌和素材格，frame(t) 镜头底座（x, y, s：s = 1 时画面高 2 个单位），
 * pulses = 镜头每次「推近一下再慢慢复位」的时刻和朝向，final = 结尾铺满用哪块素材（window 地面格 / inlay 牌面嵌片 / mosaic 一整幅牌阵 / ground 已经整屏）。
 * 这里统一做：镜头、灯跟着镜头走、结尾铺满（素材块长到整屏，牌往外退场）、最后几帧素材原样整屏（不受光不调色，接下一段不跳）。
 */
import * as THREE from 'three'
import * as K from './intro3d-kit.js'
import * as T from './intro3d-mahjong-tiles.js'
import { SOLO } from './intro3d-mahjong-solo.js'
import { ARRAY } from './intro3d-mahjong-array.js'

const DIRECTORS = { ...SOLO, ...ARRAY }
const TABLES = new Set(['felt', 'felt-deep', 'felt-blue', 'felt-red', 'velvet', 'wood', 'walnut', 'marble'])

export async function buildMahjong(ctx) {
  const { A, plan, media, seed, env, fov, D, renderer } = ctx
  const cfg = ctx.cfg
  const portrait = A < 1
  const seq = DIRECTORS[cfg.seq] ? String(cfg.seq) : 'walk'
  const total = Number(plan.total) || 6
  const marks = Array.isArray(plan.marks) && plan.marks.length ? plan.marks : [{ at: 0.4, end: 1.0, hold: Math.max(1.2, total - 1.4), media: 0 }]
  const B = plan.beats || {}
  const full = cfg.finale !== 'hold'
  const fin0 = B.finale || { at: Math.max(0, total - 1.3), end: Math.max(0, total - 0.12) }
  // 铺满只占结尾前面一截（有标题时后面停一会儿给标题），镜头复位 / 铺满 / 交接都按这一截算
  const fin = B.spread && B.spread.end > B.spread.at ? B.spread : fin0
  const setupEnd = B.setup ? B.setup.end : marks[0].at
  const camMode = ['pulse', 'track', 'drift', 'still'].includes(String(cfg.cam)) ? String(cfg.cam) : 'pulse'
  const mediaOf = (k) => media[((marks[Math.min(marks.length - 1, Math.max(0, k))] || {}).media ?? k) % media.length]
  renderer.localClippingEnabled = true

  // 牌面的字（凹刻）要等字体到了再画
  try {
    if (document.fonts && typeof document.fonts.load === 'function') await document.fonts.load(K.fontCss('serif', 80), '中發萬東南西北一二三四五六七八九')
  } catch (err) {
    ctx.warn('牌面字体没加载出来，用了系统字体')
  }

  ctx.titleMode = 'rise'
  ctx.titleFont = 'serif'
  ctx.titlePos = seq === 'circle' || (seq === 'walk' && cfg.path === 'ring') ? 'center' : 'lower'

  const scene = new THREE.Scene()
  scene.environment = env
  scene.environmentIntensity = 0.4
  scene.background = new THREE.Color('#071510')
  const camera = new THREE.PerspectiveCamera(fov, A, 0.02, 80)
  scene.add(camera)

  // 光：左上前方一盏主光（软阴影落在右下）、天光、桌子正上方一盏台灯（中间亮、四周暗）
  const key = new THREE.DirectionalLight('#fff3e2', 1.75)
  key.castShadow = true
  key.shadow.mapSize.set(4096, 4096)
  const sc = key.shadow.camera
  sc.left = -A * 2.4 - 0.6
  sc.right = A * 2.4 + 0.6
  sc.top = 2.8
  sc.bottom = -2.8
  sc.near = 0.5
  sc.far = 24
  key.shadow.bias = -0.00025
  key.shadow.normalBias = 0.005
  scene.add(key, key.target)
  scene.add(new THREE.HemisphereLight('#fff8ee', '#1b2a22', 0.34))
  const lamp = new THREE.SpotLight('#ffe8c8', 9, 0, 0.85, 0.95, 2)
  scene.add(lamp, lamp.target)

  const TS = 70
  // #rrggbb = 这个颜色的台呢（intro3d-kit.js 的 makeSurface 认）
  const tableKey = TABLES.has(String(cfg.table)) || /^#[0-9a-f]{6}$/i.test(String(cfg.table)) ? String(cfg.table).toLowerCase() : 'felt'
  const table = new THREE.Mesh(new THREE.PlaneGeometry(TS, TS), K.surfaceMaterial(tableKey, seed % 83, { uvScale: TS }))
  table.receiveShadow = true
  scene.add(table)

  const J = { THREE, K, T, scene, A, D, fov, portrait, cfg, seq, marks, B, total, fin, full, setupEnd, media, mediaOf, seed, rnd: K.rng(seed + 811), camMode }
  const dir = DIRECTORS[seq](J)

  // ── 结尾交接 ──
  const F = dir.final || { kind: 'ground', m: mediaOf(marks.length - 1) }
  const hH = 2 * Math.tan((fov * Math.PI) / 360)
  const hand = K.fullscreenPlane(hH * A, hH, K.mediaTex(F.m, A))
  hand.position.set(0, 0, -1)
  hand.material.depthTest = false
  camera.add(hand)
  let spread = null
  if (full && (F.kind === 'inlay' || F.kind === 'mosaic')) {
    const w0 = F.kind === 'mosaic' ? F.rect.w : F.kit.inlayW
    const h0 = F.kind === 'mosaic' ? F.rect.h : F.kit.inlayH
    const win = T.makeWindow(scene, F.m, 0, 0, w0, h0, { halo: false, transparent: F.kind === 'mosaic', r: Math.min(w0, h0) * 0.06 })
    win.visible = false
    spread = { win, z: 0 }
  } else if (full && F.kind === 'window') spread = { win: F.win, z: 0.0016 }

  const pulses = Array.isArray(dir.pulses) ? dir.pulses : []
  /** 镜头：底座 + 每次揭开一个素材推近一点再慢慢复位（pulse / track），drift 慢慢漂，still 不动；结尾回到底座 */
  function camAt(t) {
    const f = dir.frame(t)
    let x = f.x
    let y = f.y
    let s = f.s
    if (camMode === 'pulse' || camMode === 'track') {
      let push = 0
      let sx = 0
      let sy = 0
      for (const p of pulses) {
        const u = t - p.t
        if (u <= 0 || u > 2.6) continue
        const e = u < 0.45 ? K.easeOut(u / 0.45) : 1 - K.smooth((u - 0.45) / 1.7)
        push += e * (p.amp ?? 0.1)
        sx += e * (p.x - f.x) * (p.shift ?? 0.3)
        sy += e * (p.y - f.y) * (p.shift ?? 0.3)
      }
      push = Math.min(0.24, push)
      x += sx
      y += sy
      s *= 1 - push
    } else if (camMode === 'drift') {
      s *= 1 - 0.05 * K.smooth(K.seg(t, 0, fin.at))
      x += K.noise1(t * 0.35, seed) * 0.012
      y += K.noise1(t * 0.3, seed + 5) * 0.01
    }
    if (t > fin.at) {
      const b = dir.frame(fin.end)
      const k = K.easeInOut(K.seg(t, fin.at, fin.at + (fin.end - fin.at) * 0.7))
      x = K.lerp(x, b.x, k)
      y = K.lerp(y, b.y, k)
      s = K.lerp(s, b.s, k)
    }
    return { x, y, s }
  }

  function update(t) {
    let r0 = null
    if (spread && F.kind === 'inlay' && t >= fin.at) {
      // 嵌片从哪儿开始长：结尾开始那一刻那张牌在哪（逐帧都由时间决定，先摆到那一刻读位置）
      dir.update(fin.at)
      const p = F.tile.g.position
      r0 = { x: p.x, y: p.y, w: F.kit.inlayW, h: F.kit.inlayH, r: Math.min(F.kit.inlayW, F.kit.inlayH) * 0.06, z: p.z + F.kit.TT / 2 + 0.004 }
    }
    dir.update(t)
    const cam = camAt(t)
    let endK = 0
    if (full && t >= fin.at) {
      const k = K.seg(t, fin.at, fin.end)
      const fb = dir.frame(fin.end)
      if (spread) {
        const win = spread.win
        if (!r0) r0 = F.kind === 'mosaic' ? { x: F.rect.x, y: F.rect.y, w: F.rect.w, h: F.rect.h, r: Math.min(F.rect.w, F.rect.h) * 0.02, z: F.z } : { ...spread.win0, z: 0.0016 }
        const zW = r0.z
        const hh = (D * fb.s - zW) / D
        const hw = A * hh
        const a0 = F.kind === 'mosaic' ? 0.3 : 0.06
        const e = K.easeInOut(K.seg(k, a0, 0.86))
        win.visible = true
        win.mesh.position.z = zW
        spread.dirty = true
        win.setRect(K.lerp(r0.x, fb.x, e), K.lerp(r0.y, fb.y, e), K.lerp(r0.w, hw * 2, e), K.lerp(r0.h, hh * 2, e), K.lerp(r0.r, 0, e))
        if (F.kind === 'mosaic') win.mat.opacity = K.easeInOut(K.seg(k, 0, 0.28))
      }
      if (F.kind === 'window' || F.kind === 'ground') {
        const ex = K.seg(t, fin.at, fin.at + (fin.end - fin.at) * 0.78)
        for (const tile of dir.tiles || []) {
          const g = tile.g
          if (!g.visible) continue
          let dx = g.position.x - fb.x
          let dy = g.position.y - fb.y
          const L = Math.hypot(dx, dy)
          if (tile.exitDir) {
            dx = tile.exitDir.x
            dy = tile.exitDir.y
          } else if (L < 0.05) {
            dx = 1
            dy = 0.25
          } else {
            dx /= L
            dy /= L
          }
          const delay = (1 - Math.min(1, L / (A + 1))) * 0.25
          const e = K.easeIn(K.seg(ex, delay, delay + 0.72))
          g.position.x += dx * (2 * A + 1.8) * e
          g.position.y += dy * (2 * A + 1.8) * e
        }
      }
      hand.material.opacity = K.easeInOut(K.seg(k, 0.86, 1))
      hand.visible = hand.material.opacity > 0.001
      endK = K.seg(k, 0.5, 1)
    } else {
      hand.material.opacity = 0
      hand.visible = false
      if (spread && F.kind !== 'window') spread.win.visible = false
      // 抽帧可以乱序：先画过结尾再画前面的帧，铺满过的地面格要还原
      if (spread && F.kind === 'window' && spread.dirty) {
        const w0 = spread.win0
        spread.win.setRect(w0.x, w0.y, w0.w, w0.h, w0.r)
        spread.win.mesh.position.z = w0.z
        spread.dirty = false
      }
    }

    camera.position.set(cam.x, cam.y, D * cam.s)
    camera.up.set(0, 1, 0)
    camera.lookAt(cam.x, cam.y, 0)
    camera.updateMatrixWorld()
    key.position.set(cam.x - 1.6, cam.y + 2.4, 6.2)
    key.target.position.set(cam.x, cam.y, 0)
    key.target.updateMatrixWorld()
    // 台灯稍微偏到左上：正对镜头放的话平牌面上会反出一块正中的白斑
    lamp.position.set(cam.x - 0.9, cam.y + 1.1, 4.4)
    lamp.target.position.set(cam.x, cam.y - 0.05, 0)
    lamp.target.updateMatrixWorld()

    const extra = typeof dir.fx === 'function' ? dir.fx(t) || {} : {}
    return Object.assign({ vignette: 0.42 * (1 - endK), grain: 0.016 * (1 - endK) }, extra)
  }

  if (spread && F.kind === 'window') {
    const R0 = F.win.rect
    spread.win0 = { x: R0.x, y: R0.y, w: R0.w, h: R0.h, r: R0.r, z: F.win.mesh.position.z }
  }
  return { scene, camera, update, fadeIn: cfg.open !== 'cut' }
}
