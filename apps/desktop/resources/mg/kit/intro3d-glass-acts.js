/**
 * intro3d-glass-acts.js —— 玻璃球组的导演（每个都只由时间决定）：
 * - ring 环绕：人站在中间，一圈 / 一带 / 几圈玻璃球绕着人转（单环、星环、大小环、随机环绕、斜环、原子轨道、螺旋、竖环光圈、贴地环），
 *   全身像时球只在头和脚之间；可悬空 / 银色细杆 / 细丝吊着 / 放在地上；球上可以带素材遮罩；
 * - field 平面光珠：玻璃球摆在一个平面上（地面 / 悬空的水平面 / 竖直面 / 方阵 / 波浪 / 半球穹顶），每颗球上一个正对镜头的圆形素材；
 *   穹顶类中间正对镜头放一段素材（front），镜头最后穿过玻璃球推进去；
 * - pack 隐形容器：球装在看不见的方盒 / 球形 / 立柱 / 长方块里（有地面时一颗颗堆起来）；
 * - walk 侧面行走：侧面的人往前走、镜头跟着走，两侧的玻璃球不动（画面上往左滑过去）；
 * - fly 穿越：镜头穿过一片 / 一圈圈玻璃球，推到最后那段素材上整屏。
 */
import * as THREE from 'three'
import * as K from './intro3d-kit.js'
import { dress, dropY, gravity, pack3d, rr, settle } from './intro3d-glass-cast.js'

const V3 = THREE.Vector3
const SPIN = { slow: 0.6, mid: 1, fast: 1.6 }
const spinK = (J) => SPIN[String(J.cfg.spin)] ?? 1
const DENS = { few: 0.65, mid: 1, many: 1.45 }
const WAVE_A = 0.08
const dens = (J) => DENS[String(J.cfg.density)] || 1

// ── ring：环绕人像 ─────────────────────────────────────────────────
/** 环的预设：R 半径（横屏，竖屏按比例缩但不小于人的半宽）、y 在「中间区域」的高度（0 = 下沿，1 = 上沿）、tilt 前低后高几度、roll 左右歪几度、
 * count 带状随机放几颗（不给 = 沿圈按间距排满）、r 球半径范围、jR / jY 带宽（半径 / 高度方向抖多少）、w 转速（弧度 / 秒，正负 = 方向） */
const RINGS = {
  single: [{ R: 1.08, y: 0.5, tilt: 16, r: [0.1, 0.1], gapK: 2.0, w: 0.35 }],
  star: [{ R: 1.12, y: 0.5, tilt: 14, count: 64, r: [0.018, 0.062], jR: 0.32, jY: 0.04, w: 0.28 }],
  dual: [
    { R: 0.82, y: 0.74, tilt: 16, r: [0.06, 0.075], gapK: 1.8, w: 0.45 },
    { R: 1.48, y: 0.3, tilt: 12, r: [0.1, 0.13], gapK: 1.7, w: -0.28 }
  ],
  random: [{ R: 1.2, y: 0.5, tilt: 8, count: 30, r: [0.035, 0.115], jR: 0.55, jY: 0.42, w: 0.24 }],
  roll: [{ R: 1.12, y: 0.52, tilt: 14, roll: 22, count: 56, r: [0.02, 0.065], jR: 0.28, jY: 0.04, w: 0.3 }],
  atom: [
    { R: 0.92, y: 0.55, tilt: 22, roll: 30, r: [0.055, 0.07], gapK: 1.9, w: 0.5 },
    { R: 1.42, y: 0.55, tilt: 22, roll: -30, r: [0.07, 0.09], gapK: 1.9, w: -0.38 }
  ],
  helix: [{ R: 1.0, helix: [0.08, 0.92], turns: 2.3, r: [0.065, 0.085], gapK: 1.55, w: 0.42 }],
  halo: [{ R: 'halo', vertical: true, r: [0.045, 0.075], gapK: 2.0, w: 0.3 }],
  stand: [{ R: 1.15, y: 0.5, tilt: 0, count: 14, r: [0.08, 0.14], jR: 0.35, jY: 0.45, w: 0 }],
  standspin: [{ R: 1.15, y: 0.5, tilt: 0, count: 14, r: [0.08, 0.14], jR: 0.35, jY: 0.45, w: 0.22 }],
  hang: [{ R: 1.05, y: 0.45, tilt: 0, count: 16, r: [0.06, 0.13], jR: 0.4, jY: 0.35, w: 0.12 }],
  low: [{ R: 1.2, y: 0.06, tilt: 10, count: 34, r: [0.04, 0.1], jR: 0.35, jY: 0.05, w: 0.22 }],
  floor: [{ R: 1.55, y: 0, tilt: 0, r: [0.11, 0.17], gapK: 1.45, w: 0 }]
}

/** 地上一颗半径 r 的球最靠前能放到哪（z 最大），所有镜头位置里都整颗在画面下沿以上 */
function floorSeenZ(J, r) {
  const ok = (z) => J.checkPoses().every((p) => {
    const q = J.proj(0, J.floorY + r, z, p)
    return q.d > 0.3 && q.sy - r * q.k * 1.1 > -0.95
  })
  let a = -12
  let b = J.base.pos.z - 0.5
  if (ok(b)) return b
  for (let k = 0; k < 40; k += 1) {
    const m = (a + b) / 2
    if (ok(m)) a = m
    else b = m
  }
  return a
}

function ringItems(J) {
  const { region, portrait, mid } = J
  const mount = String(J.cfg.mount || 'none')
  const specs = RINGS[String(J.cfg.ring)] || RINGS.star
  const span = region.yHigh - region.yLow
  const halfW = mid.on ? region.halfW : 0.35
  const zP = mid.on ? mid.rect.z : 0
  const sc = portrait ? 0.5 : 1
  const items = []
  specs.forEach((s, ri) => {
    const vertical = Boolean(s.vertical)
    // 竖环：半身像套在头肩后面（像光圈）；全身像套在身体中部、不过头和脚
    const halo = s.R === 'halo'
    let R = halo ? (J.mid.full ? Math.min(span * 0.5, portrait ? 0.55 : 0.8) : portrait ? 0.4 : 0.58) : Math.max(s.R * sc, halfW * (portrait ? 1.05 : 1.15) + s.r[1])
    if (mount === 'floor') R = Math.max(R, halfW + s.r[1] * 2)
    const yC = halo ? (J.mid.full ? region.yLow + span * 0.5 : region.yHead - (portrait ? 0.3 : 0.4)) : region.yLow + span * (s.y ?? 0.5)
    // 斜的环上下不能出中间区域
    let tilt = s.tilt ?? 0
    const jY = (s.jY ?? 0) * span
    const room = Math.max(0.05, Math.min(region.yHigh - yC, yC - region.yLow) - jY - s.r[1])
    if (!vertical && R * Math.sin((tilt * Math.PI) / 180) > room) tilt = (Math.asin(K.clamp(room / R, 0, 1)) * 180) / Math.PI
    const ring = { R, yC, z: vertical ? zP - 0.5 : zP, tilt: (tilt * Math.PI) / 180, roll: ((s.roll ?? 0) * Math.PI) / 180, w: (s.w ?? 0.3) * spinK(J), vertical, ri }
    // 半身像的下沿在画面外，脚边那圈地面拍不到：落地的环整个摆到人身后看得见的那片地上（全身像照旧围在脚边）
    if (mount === 'floor' && mid.on && !mid.full) {
      ring.z = Math.min(ring.z, floorSeenZ(J, s.r[1]) - R)
      ring.back = true
    }
    const local = []
    if (s.count) {
      const n = Math.round(s.count * dens(J) * (portrait ? 0.7 : 1))
      const cands = []
      for (let i = 0; i < n * 30; i += 1) {
        const r = s.r[0] + (s.r[1] - s.r[0]) * Math.pow(J.rnd(), 1.5) * (portrait ? 0.8 : 1)
        cands.push({ phi: J.rnd() * Math.PI * 2, rho: R * (1 + (s.jR ?? 0) * (J.rnd() * 2 - 1) * 0.5), h: jY * (J.rnd() * 2 - 1), r })
      }
      cands.sort((a, b) => b.r - a.r)
      const xyz = cands.map((c) => ({ ...c, x: c.rho * Math.cos(c.phi), y: c.h, z: c.rho * Math.sin(c.phi) }))
      // 不能离人太近（转到前面会穿过人）
      const ok = xyz.filter((c) => c.rho - c.r > halfW * 0.92)
      local.push(...pack3d(ok, { max: n, gap: 0.1 }))
    } else {
      let phi = J.rnd() * Math.PI * 2
      const end = phi + Math.PI * 2
      let prev = s.r[1]
      const turns = s.helix ? s.turns : 1
      const total = Math.PI * 2 * turns
      let acc = 0
      while (acc < total - 1e-6) {
        const r = (s.r[0] + (s.r[1] - s.r[0]) * J.rnd()) * (portrait ? 0.85 : 1)
        const step = ((prev + r) * (s.gapK ?? 1.8)) / R
        if (acc + step > total - (s.helix ? 0 : step * 0.5)) break
        acc += step
        const p = phi + acc
        let h = 0
        if (s.helix) h = region.yLow + span * K.lerp(s.helix[0], s.helix[1], acc / total) - yC
        local.push({ phi: p, rho: R, h, r, x: R * Math.cos(p), y: h, z: R * Math.sin(p) })
        prev = r
      }
      void end
    }
    for (const c of local) items.push({ ...c, ring, mount })
  })
  return items
}
/** 环上一颗球在 t 时刻的世界位置 */
function ringPos(it, t, extra = {}) {
  const g = it.ring
  const phi = it.phi + g.w * t + (extra.dphi || 0)
  const rho = it.rho * (extra.rhoK || 1)
  let x
  let y
  let z
  if (g.vertical) {
    x = rho * Math.cos(phi)
    y = rho * Math.sin(phi)
    z = 0
  } else {
    x = rho * Math.cos(phi)
    y = it.h
    z = rho * Math.sin(phi)
    // 前低后高：绕 x 轴转（+z 朝镜头那边往下）
    const y1 = y * Math.cos(g.tilt) - z * Math.sin(g.tilt)
    const z1 = y * Math.sin(g.tilt) + z * Math.cos(g.tilt)
    y = y1
    z = z1
    if (g.roll) {
      const x2 = x * Math.cos(g.roll) - y * Math.sin(g.roll)
      const y2 = x * Math.sin(g.roll) + y * Math.cos(g.roll)
      x = x2
      y = y2
    }
  }
  return { x, y: g.yC + y + (extra.dy || 0), z: g.z + z }
}

function dirRing(J) {
  const { cfg, setup, floorOn } = J
  const items = ringItems(J)
  const mount = String(cfg.mount || 'none')
  const balls = items.map(() => J.ball({ mount: mount === 'floor' || mount === 'rod' ? (floorOn ? mount : 'none') : mount }))
  dress(J, balls, cfg.balls)
  const R = Math.max(...items.map((it) => it.ring.R), 0.8)
  const back = items.find((it) => it.ring.back)
  // 环摆在人身后时：光圈对着人和环中间，放大到两边都照到（人不能暗下去）
  if (back) J.spot(0, back.ring.z * 0.4, R + 0.6 + Math.abs(back.ring.z) * 0.6)
  else J.spot(0, (J.mid.on ? J.mid.rect.z : 0) - 0.3, R + 0.6)
  const enter = String(cfg.enter || 'pop')
  const su = Math.max(0.3, setup.end - setup.at)
  const order = items.map((it, i) => ({ i, k: (((it.phi % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2) }))
  const delay = new Array(items.length)
  order.forEach((o) => {
    delay[o.i] = o.k
  })
  return {
    balls,
    update(t) {
      items.forEach((it, i) => {
        const e = K.seg(t, setup.at + delay[i] * su * 0.55, setup.at + delay[i] * su * 0.55 + su * 0.45)
        let sc = 1
        const ex = {}
        let seat
        if (enter === 'pop') sc = e <= 0 ? 0 : K.easeOutBack(e, 0.9)
        else if (enter === 'gather') {
          const g = K.easeInOut(K.seg(t, setup.at, setup.end))
          ex.rhoK = K.lerp(3.4, 1, g)
          ex.dphi = (1 - g) * 1.6
        } else if (enter === 'rise') ex.dy = -2.6 * (1 - K.easeOut(K.seg(t, setup.at, setup.end)))
        let p = ringPos(it, t, ex)
        if (it.mount === 'floor') p = { ...p, y: J.restY('floor', it.r) }
        if (enter === 'drop' && it.mount === 'floor') {
          seat = p.y
          p.y += dropY(e, 2.6)
          if (e <= 0) sc = 0
        }
        balls[i].place(p.x, p.y, p.z, it.r * sc, seat)
      })
    }
  }
}

// ── field：平面光珠（球上正对镜头的圆形素材）──────────────────────────────
function dirField(J) {
  const { cfg, setup, portrait, A } = J
  const mode = String(cfg.field || 'floor')
  const mix = cfg.sizes === 'mix'
  const L = !portrait
  const items = []
  let flat = true
  const cands = []
  if (mode === 'floor' || mode === 'float' || mode === 'grid' || mode === 'wave') {
    // 平铺在一个水平面上：地面（球放在地上）/ 悬空的平面；镜头往下看一点才看得到一片
    const planeY = mode === 'float' || mode === 'wave' ? -0.55 : J.floorY
    if (mode !== 'float' && mode !== 'wave') J.setFloorY(-0.75)
    const py = mode === 'float' || mode === 'wave' ? planeY : J.floorY
    J.setTilt(15, new V3(0, py + 0.15, -0.7))
    if (mode === 'grid') {
      const r = (L ? 0.12 : 0.09) / Math.sqrt(dens(J))
      const pitch = r * 2.9
      for (let z = 0.6; z > -2.6; z -= pitch * 1.05) {
        const half = J.unproj(A * 0.94, 0, z).x
        const n = Math.floor((half * 2) / pitch)
        for (let c = 0; c < n; c += 1) cands.push({ x: (c - (n - 1) / 2) * pitch + (Math.round((0.6 - z) / pitch) % 2 ? pitch / 2 : 0), y: py + r, z, r, mount: J.floorOn ? 'floor' : 'none' })
      }
      items.push(...settle(J, cands, { margin: 0.012, shrink: 0 }))
    } else {
      // 波浪：球会上下动，摆的时候按「球 + 上下起伏那一段」来排（只在竖直方向留余量），动起来也不叠
      const dy = mode === 'wave' ? WAVE_A : 0
      // 悬空的那一面：按画面位置均匀取点（从画面下沿铺到远处），再沿视线落到那个水平面上 —— 不然只占画面中间一条、远处挤成一团
      const onPlane = (sx, sy, yP) => {
        const a = J.unproj(sx, sy, 0)
        const b = J.unproj(sx, sy, -1)
        const dyz = b.y - a.y
        if (Math.abs(dyz) < 1e-5) return new V3(0, 0, 1e9)
        return a.clone().lerp(b, (yP - a.y) / dyz)
      }
      for (let i = 0; i < 1600; i += 1) {
        const r = (mix ? 0.05 + 0.17 * Math.pow(J.rnd(), 1.4) : 0.12) * (L ? 1 : 0.72)
        let x
        let z
        if (mode === 'float' || mode === 'wave') {
          const p = onPlane(rr(J, -0.96, 0.96) * A, rr(J, -0.9, 0.6), py + r)
          if (!(p.z < J.base.pos.z - 0.8 && p.z > -4.6)) continue
          x = p.x
          z = p.z
        } else {
          z = rr(J, -2.6, 0.7)
          x = J.unproj(rr(J, -0.96, 0.96) * A, 0, z).x
        }
        cands.push({ x, y: py + r, z, r, dy, mount: mode === 'floor' && J.floorOn ? 'floor' : 'none' })
      }
      cands.sort((a, b) => b.r - a.r)
      const n0 = mode === 'floor' ? (mix ? 34 : 30) : mix ? 44 : 40
      items.push(...settle(J, cands, { max: Math.round(n0 * dens(J) * (L ? 1 : 0.6)), margin: 0.018 }))
    }
  } else if (mode === 'wall') {
    // 一个竖直面（正对镜头），大小不一，互不重叠
    for (let i = 0; i < 1600; i += 1) {
      const r = (mix ? 0.05 + 0.2 * Math.pow(J.rnd(), 1.6) : L ? 0.13 : 0.1) * (L ? 1 : 0.8)
      const p = J.unproj(rr(J, -0.95, 0.95) * A, rr(J, -0.92, 0.92), 0)
      cands.push({ x: p.x, y: p.y, z: 0, r, mount: 'none' })
    }
    cands.sort((a, b) => b.r - a.r)
    items.push(...settle(J, cands, { max: Math.round((mix ? 60 : 48) * dens(J) * (L ? 1 : 0.6)), margin: 0.015, avoidMid: true }))
  } else if (mode === 'dome') {
    // 半球穹顶（小于半球）：中间正对镜头是一段素材（front），球在它后面一圈圈排开；素材在穹顶半径以内
    const Rd = L ? 1.75 : 1.15
    const c = new V3(0, 0, 0)
    for (let i = 0; i < 1600; i += 1) {
      const cosT = K.lerp(Math.cos((80 * Math.PI) / 180), Math.cos((20 * Math.PI) / 180), J.rnd())
      const sinT = Math.sqrt(1 - cosT * cosT)
      const psi = J.rnd() * Math.PI * 2
      const r = (mix ? 0.06 + 0.12 * Math.pow(J.rnd(), 1.3) : 0.12) * (L ? 1 : 0.75)
      cands.push({ x: c.x + Rd * sinT * Math.cos(psi), y: c.y + Rd * sinT * Math.sin(psi), z: c.z - Rd * cosT, r, mount: 'none', psi, sinT, cosT })
    }
    cands.sort((a, b) => b.r - a.r)
    items.push(...settle(J, cands, { max: Math.round(44 * dens(J) * (L ? 1 : 0.6)), margin: 0.02, avoidMid: true }))
    items.forEach((it) => {
      it.dome = { Rd, c }
    })
  }
  const balls = items.map((it) => J.ball({ mount: it.mount }))
  dress(J, balls, cfg.balls || 'one')
  // 地上那一片：光圈只照中间（一个椭圆的光池，四周黑下去）
  J.spot(0, mode === 'wall' || mode === 'dome' ? -0.4 : -0.85, mode === 'wall' || mode === 'dome' ? 2.2 : L ? 1.45 : 0.95, { y: J.floorY })
  const su = Math.max(0.3, setup.end - setup.at)
  const far = Math.max(...items.map((it) => Math.hypot(it.x, it.y - (mode === 'dome' || mode === 'wall' ? 0 : J.floorY), it.z + 0.7)), 1)
  const domeW = 0.07 * spinK(J)
  const enter = String(cfg.enter || 'pop')
  const sys = items.map((it) => J.proj(it.x, it.y, it.z).sy)
  const sy0 = Math.min(...sys, 0)
  const sy1 = Math.max(...sys, 0)
  const dropK = sys.map((v) => (v - sy0) / Math.max(1e-3, sy1 - sy0))
  // 结尾 into：镜头推进前排中间那一颗（它的圆形素材盖满整屏）
  let target = null
  if (J.finale === 'into' && items.length) {
    let best = -1e9
    items.forEach((it, i) => {
      const q = J.proj(it.x, it.y, it.z)
      const score = it.z * 0.6 - Math.hypot(q.sx, q.sy) + it.r * 2
      if (score > best) {
        best = score
        target = i
      }
    })
  }
  const frontIn = J.mid.on && J.mid.kind === 'front'
  return {
    balls,
    flat,
    handMedia: target !== null ? () => J.ballClips[(cfg.balls === 'multi' ? target : 0) % J.ballClips.length] : undefined,
    finalePose:
      target !== null
        ? () => {
          const it = items[target]
          const d = (0.72 * it.r * 1.15) / J.TH
          return { pos: new V3(it.x, it.y, it.z + d), look: new V3(it.x, it.y, it.z) }
        }
        : undefined,
    frontAlpha: frontIn ? (t) => K.smooth(K.seg(t, setup.at, setup.at + su * 0.45)) : undefined,
    update(t) {
      items.forEach((it, i) => {
        const dd = Math.hypot(it.x, it.y - (it.dome ? 0 : J.floorY), it.z + 0.7) / far
        const t0 = setup.at + (frontIn ? su * 0.3 : 0) + dd * su * 0.45
        const e = K.seg(t, t0, t0 + su * 0.4)
        let sc = enter === 'none' ? 1 : e <= 0 ? 0 : K.easeOutBack(e, 0.9)
        let { x, y, z } = it
        let seat
        if (it.dome) {
          const psi = it.psi + domeW * t
          x = it.dome.Rd * it.sinT * Math.cos(psi)
          y = it.dome.Rd * it.sinT * Math.sin(psi)
        } else if (mode === 'wave') y += WAVE_A * Math.sin(2.2 * t - (it.x + it.z) * 2.4)
        if (enter === 'drop') {
          // 画面上靠下的先落（落下来那一路都在已经落好的球上面）
          const t1 = setup.at + dropK[i] * su * 0.6
          const e1 = K.seg(t, t1, t1 + su * 0.45)
          seat = y
          y += dropY(e1, 2.6)
          sc = e1 <= 0 ? 0 : 1
        }
        balls[i].place(x, y, z, it.r * sc, seat)
      })
    }
  }
}

// ── pack：隐形容器 ─────────────────────────────────────────────────
function dirPack(J) {
  const { cfg, setup, portrait, floorOn, mid } = J
  const L = !portrait
  const shape = String(cfg.pack || 'box')
  const mix = cfg.sizes === 'mix'
  const radius = () => (mix ? 0.045 + 0.075 * Math.pow(J.rnd(), 1.3) : L ? 0.075 : 0.06)
  if (!mid.on && floorOn) J.setFloorY(-0.85)
  const fy = J.floorY
  const out = []
  /** 一个容器：shape box（cx, cy, cz, w, h, d）/ cyl（cx, cz, r, h）/ sphere（cx, cy, cz, R）；有地面就从地面堆起来 */
  const fill = (c, n) => {
    const cands = []
    for (let i = 0; i < n * 40; i += 1) {
      const r = radius()
      let x
      let y
      let z
      if (c.kind === 'sphere') {
        const u = new V3(J.rnd() * 2 - 1, J.rnd() * 2 - 1, J.rnd() * 2 - 1)
        if (u.lengthSq() > 1) continue
        const p = u.multiplyScalar(Math.max(0, c.R - r))
        x = c.cx + p.x
        y = c.cy + p.y
        z = c.cz + p.z
      } else if (c.kind === 'cyl') {
        const a = J.rnd() * Math.PI * 2
        const q = Math.sqrt(J.rnd()) * Math.max(0, c.r - r)
        x = c.cx + Math.cos(a) * q
        z = c.cz + Math.sin(a) * q
        y = c.y0 + r + J.rnd() * Math.max(0, c.h - 2 * r)
      } else {
        x = c.cx + (J.rnd() - 0.5) * Math.max(0, c.w - 2 * r)
        y = c.y0 + r + J.rnd() * Math.max(0, c.h - 2 * r)
        z = c.cz + (J.rnd() - 0.5) * Math.max(0, c.d - 2 * r)
      }
      cands.push({ x, y, z, r })
    }
    let got
    if (c.stack) {
      // 堆：从下往上落（在容器里），超过顶的不要
      const loose = pack3d(cands.sort((a, b) => a.y - b.y), { gap: 0.04, max: n * 3 })
      got = gravity(loose, c.y0, c.y0 + c.h, 0.03).slice(0, n)
    } else got = pack3d(cands, { gap: 0.05, max: n, into: out })
    out.push(...got)
  }
  const base = floorOn ? fy : null
  if (shape === 'box' || shape === 'slab') {
    const w = shape === 'slab' ? (L ? 2.1 : 1.0) : L ? 1.9 : 0.95
    const h = shape === 'slab' ? (L ? 1.25 : 1.55) : L ? 1.1 : 1.35
    const d = shape === 'slab' ? 0.26 : L ? 0.85 : 0.6
    const y0 = base ?? -h / 2
    fill({ kind: 'box', cx: 0, cz: -0.3, w, h, d, y0, stack: base !== null }, Math.round((shape === 'slab' ? 120 : 230) * dens(J) * (L ? 1 : 0.6)))
  } else if (shape === 'sphere') {
    fill({ kind: 'sphere', cx: 0, cy: floorOn ? fy + (L ? 0.85 : 0.6) : 0, cz: -0.3, R: L ? 0.9 : 0.58 }, Math.round(170 * dens(J) * (L ? 1 : 0.6)))
  } else if (shape === 'column') {
    const h = L ? 1.75 : 1.9
    fill({ kind: 'cyl', cx: 0, cz: -0.3, r: L ? 0.34 : 0.3, h, y0: base ?? -h / 2, stack: base !== null }, Math.round(220 * dens(J)))
  } else if (shape === 'columns') {
    const xs = L ? [-1.25, -0.42, 0.42, 1.25] : [-0.42, 0.42]
    const hs = L ? [1.05, 1.65, 0.8, 1.35] : [1.45, 1.0]
    xs.forEach((x, i) => {
      const h = hs[i]
      fill({ kind: 'cyl', cx: x, cz: -0.4, r: 0.25, h, y0: base ?? -h / 2, stack: base !== null }, Math.round(160 * dens(J)))
    })
  } else if (shape === 'twin') {
    // 两根立柱夹着人（堆到肩膀那么高）
    const hw = (mid.on ? J.region.halfW : 0.4) + (L ? 0.42 : 0.2)
    const y0 = base ?? J.region.yFeet
    const h = Math.min(J.region.yHigh + 0.1 - y0, L ? 2.2 : 1.9)
    for (const s of [-1, 1]) fill({ kind: 'cyl', cx: s * hw, cz: -0.35, r: L ? 0.27 : 0.15, h, y0, stack: base !== null }, Math.round((L ? 260 : 150) * dens(J)))
  }
  const balls = out.map((it) => J.ball({ mount: 'none' }))
  dress(J, balls, cfg.balls)
  J.spot(0, -0.5, L ? 1.8 : 1.2, { y: fy })
  // 没有人的时候镜头对着这一堆的中心（大小按画面高度放进去）
  if (!mid.on && out.length) {
    const yLo = Math.min(...out.map((it) => it.y - it.r))
    const yHi = Math.max(...out.map((it) => it.y + it.r))
    const xHi = Math.max(...out.map((it) => Math.abs(it.x) + it.r))
    const need = Math.max((yHi - yLo) / 1.5, (xHi * 2) / (1.6 * J.A))
    const deg = { level: 0, high: 9, low: -6 }[String(cfg.tilt)] ?? 0
    J.setTilt(deg, new V3(0, (yLo + yHi) / 2 - (floorOn ? 0.05 : 0), -0.3), J.D * K.clamp(need, 0.75, 1.4))
  }
  const enter = String(cfg.enter || 'pop')
  const su = Math.max(0.3, setup.end - setup.at)
  const m0 = J.marks[0]
  const rot = shape === 'sphere' ? 0.22 * spinK(J) : 0
  const ys = out.map((it) => it.y)
  const y0 = Math.min(...ys)
  const y1 = Math.max(...ys)
  const cz = -0.3
  const cy = shape === 'sphere' ? (floorOn ? fy + (L ? 0.85 : 0.6) : 0) : 0
  return {
    balls,
    update(t) {
      out.forEach((it, i) => {
        let { x, y, z } = it
        if (rot) {
          const a = rot * t
          const dx = x
          const dz = z - cz
          x = dx * Math.cos(a) - dz * Math.sin(a)
          z = cz + dx * Math.sin(a) + dz * Math.cos(a)
          y = cy + (y - cy)
        }
        let sc = 1
        if (enter === 'drop') {
          // 从下往上一颗颗落进去堆满
          const k = (it.y - y0) / Math.max(1e-3, y1 - y0)
          const t0 = setup.at + k * Math.max(0.6, m0.hold - setup.at - 0.6)
          const e = K.seg(t, t0, t0 + 0.5)
          y += dropY(e, 2.4)
          if (e <= 0) sc = 0
        } else if (enter === 'pop') {
          const k = Math.hypot(it.x, it.y - cy, it.z - cz) / 1.6
          const e = K.seg(t, setup.at + k * su * 0.5, setup.at + k * su * 0.5 + su * 0.45)
          sc = e <= 0 ? 0 : K.easeOut(e)
        }
        balls[i].place(x, y, z, it.r * sc)
      })
    }
  }
}

// ── walk：侧面行走（球不动，人和镜头往前走）────────────────────────────
function dirWalk(J) {
  const { cfg, total, portrait, mid, region, floorOn } = J
  const L = !portrait
  const rows = String(cfg.rows || 'both')
  const mount = String(cfg.mount || 'none')
  const v = (L ? 0.42 : 0.26) * (cfg.pace === 'fast' ? 1.5 : cfg.pace === 'slow' ? 0.7 : 1)
  const x0 = -v * total * 0.5
  const xAt = (t) => x0 + v * t
  const span = region.yHigh - region.yLow
  const mix = cfg.sizes !== 'same'
  const lanes = []
  if (rows === 'both' || rows === 'near') lanes.push({ z0: 1.0, z1: 1.55, r: [0.08, L ? 0.2 : 0.14], gap: L ? 0.55 : 0.4 })
  // 随身星环那种：后面那排再往后挪（星环跟着人走，不能扫到后面那排）
  if (rows === 'both' || rows === 'far') lanes.push({ z0: -0.75, z1: -1.9, r: [0.08, L ? 0.2 : 0.14], gap: L ? 0.42 : 0.32 })
  if (rows === 'star') lanes.push({ z0: -1.55, z1: -2.4, r: [0.08, L ? 0.2 : 0.14], gap: L ? 0.42 : 0.32 })
  if (cfg.density === 'many') lanes.push({ z0: -2.0, z1: -2.8, r: [0.06, 0.12], gap: 0.36 })
  const cands = []
  const xa = xAt(0) - (L ? 3 : 1.6)
  const xb = xAt(total) + (L ? 3 : 1.6)
  for (const ln of lanes) {
    const n = Math.round(((xb - xa) / ln.gap) * 3 * dens(J))
    for (let i = 0; i < n; i += 1) {
      const r = mix ? K.lerp(ln.r[0], ln.r[1], Math.pow(J.rnd(), 1.4)) : (ln.r[0] + ln.r[1]) / 2
      const z = K.lerp(ln.z0, ln.z1, J.rnd())
      const x = K.lerp(xa, xb, J.rnd())
      let y = region.yLow + span * K.lerp(0.1, 0.9, J.rnd())
      if (mount === 'floor') y = J.restY('floor', r)
      if (mount === 'hang') y = region.yLow + span * K.lerp(0.35, 0.65, J.rnd())
      cands.push({ x, y, z, r, lane: ln })
    }
  }
  // 每条道上按间距挑（不挤）+ 空间里不穿插
  const items = pack3d(cands.sort((a, b) => b.r - a.r), { gap: 0.25, max: Math.round(((xb - xa) / 0.42) * lanes.length * dens(J)) })
  // 随身星环：一圈小球跟着人走
  let ring = []
  if (rows === 'star') {
    const R = Math.max(L ? 0.95 : 0.55, region.halfW + 0.2)
    const cs = []
    for (let i = 0; i < 900; i += 1) {
      const r = 0.03 + 0.06 * Math.pow(J.rnd(), 1.5)
      const phi = J.rnd() * Math.PI * 2
      const rho = R * (1 + 0.14 * (J.rnd() * 2 - 1))
      cs.push({ phi, rho, h: 0.04 * (J.rnd() * 2 - 1), r, x: rho * Math.cos(phi), y: 0, z: rho * Math.sin(phi) })
    }
    ring = pack3d(cs.sort((a, b) => b.r - a.r), { max: L ? 36 : 24, gap: 0.1 })
  }
  const balls = items.map(() => J.ball({ mount: mount === 'rod' && floorOn ? 'rod' : mount === 'hang' ? 'hang' : mount === 'floor' && floorOn ? 'floor' : 'none' }))
  const ringBalls = ring.map(() => J.ball({ mount: 'none' }))
  dress(J, balls, cfg.balls)
  const still = mid.on && mid.m && !mid.m.video
  const rect0 = mid.on ? { ...mid.rect } : null
  const yC = region.yLow + span * 0.5
  const tilt = 14 * (Math.PI / 180)
  return {
    balls: [...balls, ...ringBalls],
    update(t) {
      const xp = xAt(t)
      if (rect0) {
        // 图片素材：走路时身体一上一下（视频素材自己会走）
        const bob = still ? 0.012 * Math.abs(Math.sin(t * Math.PI * 1.7)) : 0
        mid.set(rect0.x + xp, rect0.yb + bob, rect0.z, rect0.h, rect0.w)
      }
      J.spot(xp, -0.3, L ? 1.5 : 1.0, { y: J.floorY })
      items.forEach((it, i) => balls[i].place(it.x, it.y, it.z, it.r))
      ring.forEach((it, i) => {
        const phi = it.phi + 0.5 * t
        const x = it.rho * Math.cos(phi)
        const z = it.rho * Math.sin(phi)
        ringBalls[i].place(xp + x, yC - z * Math.sin(tilt), z * Math.cos(tilt), it.r)
      })
    },
    cam(t) {
      const xp = xAt(t)
      return { pos: J.base.pos.clone().add(new V3(xp, 0, 0)), look: J.base.look.clone().add(new V3(xp, 0, 0)) }
    }
  }
}

// ── fly：镜头穿过玻璃球，推到最后那段素材上 ──────────────────────────────
function dirFly(J) {
  const { cfg, portrait, mid, spread, D, setup } = J
  const L = !portrait
  const kind = String(cfg.tunnel || 'cloud')
  const zPanel = -6
  const hh = portrait ? 0.42 : 0.36
  if (mid.on && mid.kind === 'front') {
    const k = (D - zPanel) / D
    mid.set(0, -hh * k, zPanel, hh * 2 * k, hh * 2 * k * J.A)
  }
  const cands = []
  if (kind === 'rings') {
    // 一圈圈玻璃球排成隧道，镜头从圈中间穿过去
    for (let zi = 0; zi < 9; zi += 1) {
      const z = 1.6 - zi * 0.82
      const R = L ? 0.95 : 0.62
      const n = L ? 16 : 13
      for (let i = 0; i < n; i += 1) {
        const a = (i / n) * Math.PI * 2 + zi * 0.21
        cands.push({ x: Math.cos(a) * R, y: Math.sin(a) * R * (L ? 0.72 : 1), z, r: L ? 0.11 : 0.08 })
      }
    }
  } else {
    for (let i = 0; i < 2600; i += 1) {
      const z = K.lerp(2.4, zPanel + 0.8, J.rnd())
      const x = K.lerp(-2.4, 2.4, J.rnd()) * (L ? 1 : 0.55)
      const y = K.lerp(-1.4, 1.4, J.rnd())
      // 镜头走的那条路空出来
      if (Math.abs(x) < (L ? 0.42 : 0.28) && Math.abs(y) < 0.36) continue
      cands.push({ x, y, z, r: 0.05 + 0.13 * Math.pow(J.rnd(), 1.4) })
    }
    cands.sort((a, b) => b.r - a.r)
  }
  const items = pack3d(cands, { gap: 0.12, max: Math.round((kind === 'rings' ? 999 : 110) * dens(J) * (L ? 1 : 0.7)) })
  const balls = items.map(() => J.ball({ mount: 'none' }))
  dress(J, balls, cfg.balls)
  J.spot(0, -1.5, 3.2, { y: -1.25 })
  const end = zPanel + D * hh * ((D - zPanel) / D)
  const su = Math.max(0.3, setup.end - setup.at)
  return {
    balls,
    frontAlpha: (t) => K.smooth(K.seg(t, 0, su)),
    update(t) {
      items.forEach((it, i) => {
        const e = K.seg(t, it.z * -0.05 + 0.1, it.z * -0.05 + 0.1 + su * 0.6)
        balls[i].place(it.x, it.y + 0.02 * Math.sin(t * 1.3 + i), it.z, it.r * (e <= 0 ? 0 : K.easeOut(e)))
      })
    },
    cam(t) {
      const k = K.easeInOut(K.seg(t, setup.end * 0.6, spread.at + (spread.end - spread.at) * 0.3))
      const z = K.lerp(D, end + 1.2, k)
      const sway = 0.05 * Math.sin(t * 0.9) * (1 - k)
      return { pos: new V3(sway, 0, z), look: new V3(sway * 0.5, 0, z - 10) }
    }
  }
}

export const ACTS = { ring: dirRing, field: dirField, pack: dirPack, walk: dirWalk, fly: dirFly }
