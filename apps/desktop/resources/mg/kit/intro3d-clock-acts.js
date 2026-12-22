/**
 * intro3d-clock-acts.js —— 时钟剪辑的四组「导演」（intro3d-clock.js 调用）：
 * - sweep 扫盘外环：秒针扫一圈露出扇形素材 → 镜头拉出钟外 → 平移对准外环那张 → 外环顿挫 / 回弹 / 一口气转；
 * - numbers 数字换图：表盘数字位换成图片，镜头贴着秒针针尖跟着走；
 * - face 表盘换画：表盘内圆是画面，秒针极速扫一圈换下一张；结尾表圈往外撑开、画面铺满；
 * - dial 拨轮：镜头跟着正在拨的那张转到止挡，松手转轮快速回转（镜头不动），快停时镜头沿圆挪到下一次拨的起点。
 *
 * 每个导演返回 { update(t) 摆好这一帧所有东西, rig(t) 镜头（x, y 看的点；s = 那一层画面半高；roll 画面转角；tilt 斜拍角；az 斜拍方位）,
 * final（结尾铺满：kind 'rect' = 从这一块长到整屏，item() 给它此刻的位置大小；kind 'self' = 导演自己做，最后只交接整屏），fx(t) 后期 }。
 * 时间点全部来自 plan（shared/clockType.ts 的 planClock），这里的 sweepProgress 和那边是同一个公式。
 */
import * as THREE from 'three'
import * as K from './intro3d-kit.js'
import * as P from './intro3d-clock-parts.js'

const TAU = Math.PI * 2
const DEG = Math.PI / 180

/** 扫盘：秒针扫过的进度（0..1，不回弹）—— 和 shared/clockType.ts 的 sweepProgress 一模一样 */
export function sweepProgress(hand, n, u) {
  const x = K.clamp01(u)
  if (hand === 'whip') return (Math.exp(2.6 * x) - 1) / (Math.exp(2.6) - 1)
  if (hand === 'tick') {
    const y = x * n
    const k = Math.floor(y)
    if (k >= n) return 1
    const f = K.clamp01((y - k) / 0.45)
    return (k + (1 - Math.pow(1 - f, 3))) / n
  }
  return 0.55 * x + 0.45 * K.smooth(x)
}

const rig = (x, y, s, roll = 0, tilt = 0, az = 0) => ({ x, y, s, roll, tilt, az })
function mixRig(a, b, k, kRoll = k) {
  return { x: K.lerp(a.x, b.x, k), y: K.lerp(a.y, b.y, k), s: K.lerp(a.s, b.s, k), roll: K.lerp(a.roll, b.roll, kRoll), tilt: K.lerp(a.tilt, b.tilt, k), az: K.lerp(a.az, b.az, k) }
}
/** 画面半高至少要多少：竖着放得下 halfH、横着放得下 halfW */
const fitS = (halfH, halfW, A) => Math.max(halfH, halfW / A)
const wrapPi = (a) => {
  let v = (a + Math.PI) % TAU
  if (v < 0) v += TAU
  return v - Math.PI
}
/** 停在钟上的结尾：有标题时再拉远一点、钟往上挪，标题（屏幕下方那层）不压在钟上 */
const holdRig = (sBase, titled, roll = 0) => {
  const s = titled ? sBase * 1.55 : sBase
  return rig(0, titled ? -0.34 * s : 0, s, roll)
}
/** 离 a 最近的 2π 整数倍（转回正向时走近路） */
const nearestTurn = (a) => Math.round(a / TAU) * TAU
/** 回弹：0 → 1，冲过头 ~18% 再回来，最后停在 1 */
const eBounce = (x) => {
  const u = K.clamp01(x)
  return 1 - (1 - u) * Math.exp(-4 * u) * Math.cos(3 * Math.PI * u)
}
/** 一口气转过去，最后冲过头一点点再回来 */
const eSpin = (x) => {
  const u = K.clamp01(x)
  return u < 0.82 ? 1.035 * K.easeInOut(u / 0.82) : 1 + 0.035 * (1 - K.easeInOut((u - 0.82) / 0.18))
}
/** 世界里一个方向 (dx, dy) 在画面里朝哪（画面转了 roll） */
const toScreen = (dx, dy, roll) => [dx * Math.cos(roll) + dy * Math.sin(roll), -dx * Math.sin(roll) + dy * Math.cos(roll)]
/** 运动模糊：世界里速度 v（单位/秒）、方向 (dx, dy)，换成画面 uv 里拖多长（快门 1/48 秒） */
function blurOf(v, dx, dy, roll, s, A, cap = 0.07) {
  const [sx, sy] = toScreen(dx, dy, roll)
  const len = v / 48
  let bx = (len * sx) / (2 * s * A)
  let by = (len * sy) / (2 * s)
  const L = Math.hypot(bx, by)
  if (L > cap) {
    bx *= cap / L
    by *= cap / L
  }
  return L < 0.002 ? null : { blurX: bx, blurY: by }
}

// ── 扫盘外环 ───────────────────────────────────────────────────────

function sweepAct(J) {
  const { scene, A, cfg, plan, media, B, fin, full } = J
  const { ZF, TIP, RB } = P.GEO
  const look = P.lookOf(cfg.clock)
  const lay = plan.layout || {}
  const n = Number(lay.slots) || Math.round(360 / (Number(cfg.wedge) || 45))
  const beta = TAU / n
  const delta = (Number(lay.delta) || 0) * DEG
  const target = (lay.target !== undefined ? Number(lay.target) : 270) * DEG
  const steps = Number(lay.steps) || 3
  const finalSlot = (Number(lay.final) || 0) % n
  const Mu = Math.max(1, Math.min(media.length, n))
  const mediaAt = (k) => media[k % Mu]
  const radial = cfg.orient !== 'upright'
  const hand = String(cfg.hand || 'sweep')
  const turn = String(cfg.turn || 'tick')

  const clock = P.makeClock(J, look, { hands: cfg.hands })
  scene.add(clock.group)

  // 扇形素材：每格一个，按扇形的外接矩形（上 = 平分线朝外）cover 裁切
  const gap = (n >= 12 ? 0.6 : 0.8) * DEG
  const r0 = 0.055
  const wedges = []
  for (let k = 0; k < n; k += 1) {
    const a0 = k * beta + gap / 2
    const span = beta - gap
    const geo = new THREE.RingGeometry(r0, TIP, Math.max(14, Math.round(240 / n)), 1, Math.PI / 2 - a0 - span, span)
    const m = mediaAt(k)
    const mat = P.mediaMat(m, { sector: true })
    const u = mat.userData.u
    u.uStart.value = Math.PI / 2 - a0
    u.uDir.value = -1
    u.uSpan.value = span
    u.uReveal.value = 0
    const psi = Math.PI / 2 - (k + 0.5) * beta
    if (radial) {
      // 顺着半径朝外：外接矩形的「上」= 平分线朝外（和外环那张卡一个朝向，扇形就是那张图的一块）
      const half = Math.min(beta / 2, Math.PI / 2)
      const w = 2 * TIP * Math.sin(half)
      const yMin = r0 * Math.cos(half)
      const h = TIP - yMin
      P.fitRect(mat, Math.cos(psi) * (yMin + h / 2), Math.sin(psi) * (yMin + h / 2), w, h, psi)
    } else {
      // 一直朝上：扇形正着的外接矩形
      let x0 = Infinity
      let x1 = -Infinity
      let y0 = Infinity
      let y1 = -Infinity
      for (let i = 0; i <= 24; i += 1) {
        const a = a0 + (span * i) / 24
        for (const r of [r0, TIP]) {
          const [x, y] = P.clockXY(a, r)
          x0 = Math.min(x0, x)
          x1 = Math.max(x1, x)
          y0 = Math.min(y0, y)
          y1 = Math.max(y1, y)
        }
      }
      P.fitRect(mat, (x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0)
    }
    const mesh = new THREE.Mesh(geo, mat)
    mesh.position.z = ZF + 0.003
    mesh.receiveShadow = true
    clock.group.add(mesh)
    wedges.push({ mesh, mat, a0, span })
  }
  const over = cfg.marks === 'over' ? P.marksOverlay(look) : null
  if (over) {
    over.mesh.position.z = ZF + 0.006
    clock.group.add(over.mesh)
  }

  // 外环图片卡：素材原比例（面积一样大），内沿对齐在同一个圆上（顺着半径朝外）/ 中心在同一个圆上（一直朝上）
  const S = n >= 12 ? 0.56 : n >= 8 ? 0.74 : 0.9
  const cards = []
  for (let k = 0; k < n; k += 1) {
    const m = mediaAt(k)
    const a = K.clamp(m.aspect || 1.5, 0.56, 1.9)
    const c = P.makeCard(J, m, S * Math.sqrt(a), S / Math.sqrt(a), String(cfg.frame || 'none'), 0.07)
    c.group.visible = false
    scene.add(c.group)
    cards.push(c)
  }
  let extent = 0
  if (radial) {
    let rIn = RB + 0.16
    for (const c of cards) rIn = Math.max(rIn, Math.max(-c.box.x0, c.box.x1) / (0.9 * Math.tan(beta / 2)))
    for (const c of cards) {
      c.dist = rIn - c.box.y0
      extent = Math.max(extent, Math.hypot(Math.max(-c.box.x0, c.box.x1), rIn + (c.box.y1 - c.box.y0)))
    }
  } else {
    let rho = 0
    for (const c of cards) rho = Math.max(rho, Math.hypot(Math.max(-c.box.x0, c.box.x1), Math.max(-c.box.y0, c.box.y1)))
    const d = Math.max(RB + 0.16 + rho, rho / (0.94 * Math.sin(beta / 2)))
    for (const c of cards) c.dist = d
    extent = d + rho
  }

  // ── 时间 ──
  const sw = B.sweep || { at: 0.45, end: 2.5 }
  const settle = B.settle || { at: sw.end, end: sw.end + 0.3 }
  const pull = B.pull || { at: settle.end, end: settle.end + 0.9 }
  const pan = B.pan || { at: pull.end + 0.2, end: pull.end + 1.25 }
  const ringMarks = plan.marks.filter((m) => m.kind === 'ring')
  const reveal = (t) => TAU * sweepProgress(hand, n, K.seg(t, sw.at, sw.end))
  function secAngle(t) {
    if (t <= sw.at) return 0
    if (t < sw.end) {
      if (hand === 'tick') {
        const y = K.seg(t, sw.at, sw.end) * n
        const k = Math.floor(y)
        return beta * (k + K.easeOutBack(K.clamp01((y - k) / 0.45), 1.6))
      }
      return reveal(t)
    }
    const u = t - sw.end
    let a = TAU
    if (hand === 'whip') a += 0.12 * Math.exp(-u * 7) * Math.sin(u * 22)
    else if (hand === 'sweep') a += 0.03 * Math.exp(-u * 9) * Math.sin(u * 26)
    // 扫完以后像真钟一样每秒跳一格
    if (u >= 1) {
      const k = Math.floor(u)
      a += 6 * DEG * (k - 1 + K.easeOutBack(K.clamp01((u - k) / 0.12), 2))
    }
    return a
  }
  const tickIn = (t) => K.easeOutBack(K.seg(t, sw.end, sw.end + 0.26), 2.2)
  const H0 = (10 + 9 / 60) * 30 * DEG
  const M0 = 54 * DEG
  const eTick = (x) => K.easeOutBack(x, 1.25)
  function ringRot(t) {
    if (!ringMarks.length) return 0
    if (turn === 'spin') {
      const m = ringMarks[0]
      return (steps * beta + delta) * eSpin(K.seg(t, m.at, m.end))
    }
    let rot = 0
    ringMarks.forEach((m, r) => {
      const amt = beta + (r === 0 ? delta : 0)
      const x = K.seg(t, m.at, m.end)
      rot += amt * (turn === 'bounce' ? eBounce(x) : eTick(x))
    })
    return rot
  }

  // ── 镜头 ──
  const s0 = (1.14 * RB) / Math.min(1, A)
  const sOver = (1.06 * extent) / Math.min(1, A)
  const fc = cards[finalSlot]
  const [tx, ty] = P.clockXY(target, fc.dist)
  let sCard = 0
  for (const c of cards) sCard = Math.max(sCard, fitS((c.box.y1 - c.box.y0) / 2 / 0.64, (c.box.x1 - c.box.x0) / 2 / 0.8, A))
  const upT = radial ? Math.PI / 2 - target : Math.PI / 2
  const off = (fc.box.y0 + fc.box.y1) / 2
  const cx = tx + Math.cos(upT) * off
  const cy = ty + Math.sin(upT) * off
  // 顺着半径朝外的卡：画面转到这张的「上」朝上（往左 +90°、往右 -90°、往下 -180°）
  const rollT = radial ? wrapPi(-target) : 0
  const tilt0 = cfg.cam === 'tilt' ? 0.5 : 0
  const az0 = cfg.cam === 'tilt' ? 0.35 : 0
  const seed = J.seed

  function rigAt(t) {
    let r = rig(0, 0, s0 * (1.02 - 0.05 * K.smooth(K.seg(t, 0, settle.end))), 0, tilt0, az0)
    if (t >= pull.at) r = mixRig(r, rig(0, 0, sOver), K.easeInOut(K.seg(t, pull.at, pull.end)))
    if (t >= pan.at) {
      const pd = pan.end - pan.at
      const k = K.easeInOut(K.seg(t, pan.at, pan.end))
      const kr = K.easeInOut(K.seg(t, pan.at + pd * 0.08, pan.end))
      r = mixRig(rig(0, 0, sOver), rig(cx, cy, sCard, rollT), k, kr)
      r.s = K.lerp(sOver, sCard, K.easeInOut(K.seg(t, pan.at + pd * 0.12, pan.end)))
    }
    if (t >= pan.end) {
      // 停在那张前面：外环每顿一下镜头跟着轻轻一震
      let shake = 0
      if (turn !== 'spin') for (const m of ringMarks) if (t > m.end) shake += Math.exp(-(t - m.end) * 16) * Math.sin((t - m.end) * 55)
      const [ux, uy] = [-Math.sin(r.roll), Math.cos(r.roll)]
      r.x += ux * shake * 0.006 * sCard + K.noise1(t * 0.4, seed) * 0.004 * sCard
      r.y += uy * shake * 0.006 * sCard + K.noise1(t * 0.35, seed + 3) * 0.004 * sCard
    }
    if (t >= fin.at) {
      if (full) r.s *= 1 - 0.1 * K.easeIn(K.seg(t, fin.at, fin.end))
      else r = mixRig(r, holdRig(sOver, Boolean(plan.title), nearestTurn(r.roll)), K.easeInOut(K.seg(t, fin.at, fin.end)))
    }
    return r
  }

  let finalPose = { cx: 0, cy: 0, cz: 0, up: Math.PI / 2 }
  function update(t) {
    const rv = reveal(t)
    for (const w of wedges) w.mat.userData.u.uReveal.value = K.clamp(rv - w.a0, 0, w.span)
    if (over) over.setReveal(rv >= TAU - 1e-4 ? 7 : rv)
    const sec = secAngle(t)
    clock.setHands(H0 + 0.5 * DEG * tickIn(t), M0 + 6 * DEG * tickIn(t), sec)
    const v = (sec - secAngle(t - 1 / 60)) * 60
    clock.trailMat.opacity = t > sw.at && t < sw.end + 0.1 ? K.clamp01((v - 3) / 9) * 0.5 : 0
    clock.trail.visible = clock.trailMat.opacity > 0.002
    const rho = ringRot(t)
    for (let k = 0; k < n; k += 1) {
      const c = cards[k]
      if (t < pull.at) {
        c.group.visible = false
        continue
      }
      c.group.visible = true
      const pd = pull.end - pull.at
      const delay = 0.04 + (k / n) * 0.42
      const p = K.seg(t, pull.at + delay * pd, pull.at + (delay + 0.5) * pd)
      const e = p >= 1 ? 1 : K.easeOutBack(p, 1.3)
      const a = (k + 0.5) * beta + rho
      const [x, y] = P.clockXY(a, K.lerp(0.5, c.dist, e))
      c.group.position.set(x, y, c.lift)
      c.group.rotation.z = radial ? -a : 0
      c.group.scale.setScalar(K.lerp(0.45, 1, e))
      if (k === finalSlot) {
        const [mx, my] = P.clockXY(a, c.dist)
        finalPose = { cx: mx, cy: my, cz: c.lift + c.zMedia, up: radial ? Math.PI / 2 - a : Math.PI / 2 }
      }
    }
  }

  function fx(t) {
    const out = {}
    if (ringMarks.length && t > ringMarks[0].at && t < (ringMarks[ringMarks.length - 1].end || 0) + 0.05) {
      const w = (ringRot(t) - ringRot(t - 1 / 120)) * 120
      const r = rigAt(t)
      const b = blurOf(Math.abs(w) * fc.dist, Math.cos(target), -Math.sin(target), r.roll, r.s, A, 0.05)
      if (b) Object.assign(out, b)
    }
    return out
  }

  return {
    update,
    rig: rigAt,
    fx,
    final: { kind: 'rect', m: fc.mat.userData.m, item: () => ({ center: new THREE.Vector3(finalPose.cx, finalPose.cy, finalPose.cz), up: finalPose.up, w: fc.w, h: fc.h, r: fc.r }) }
  }
}

// ── 数字换图 ───────────────────────────────────────────────────────

function numbersAct(J) {
  const { scene, A, cfg, plan, media, fin, full } = J
  const { ZF, RB } = P.GEO
  const look = P.lookOf(cfg.clock)
  const n = Number((plan.layout || {}).slots) || 6
  const beta = TAU / n
  const sgn = cfg.spin === 'ccw' ? -1 : 1
  const Mu = Math.max(1, Math.min(media.length, n))
  const marks = plan.marks
  const tz = n <= 4 ? 0.5 : n <= 5 ? 0.44 : n <= 6 ? 0.42 : n <= 8 ? 0.36 : n <= 10 ? 0.3 : 0.27
  const rN = n <= 4 ? 0.6 : 0.65
  const tip = rN - tz / 2 - 0.03
  const posA = (k) => sgn * k * beta
  const radial = cfg.follow !== 'pan'
  const square = cfg.thumb === 'square'
  const dotsAt = []
  for (let h = 0; h < 12; h += 1) {
    const a = (h * TAU) / 12
    let near = false
    for (let k = 0; k < n; k += 1) if (Math.abs(wrapPi(a - posA(k))) < 0.2) near = true
    if (!near) dotsAt.push(a)
  }
  const clock = P.makeClock(J, look, { marks: 'none', dotsAt, dotsR: rN, tip, minLen: tip * 0.86, hourLen: tip * 0.6, hands: cfg.hands, label: false })
  scene.add(clock.group)
  const rimMat = look.handMetal > 0.5 ? new THREE.MeshStandardMaterial({ color: new THREE.Color(look.hand), metalness: 1, roughness: 0.25 }) : K.trimMaterial('chrome')
  const thumbs = []
  for (let k = 0; k < n; k += 1) {
    const m = media[(marks[k] ? marks[k].media : k) % Mu]
    const g = new THREE.Group()
    const mat = P.mediaMat(m)
    const geo = square ? P.roundRectGeo(tz, tz, tz * 0.16) : new THREE.CircleGeometry(tz / 2, 72)
    const mesh = new THREE.Mesh(geo, mat)
    mesh.castShadow = true
    mesh.receiveShadow = true
    P.fitRect(mat, 0, 0, tz, tz)
    g.add(mesh)
    let rim
    if (square) {
      const o = tz / 2 + 0.012
      const shape = K.roundRectShape(-o, -o, o, o, tz * 0.16 + 0.012)
      shape.holes.push(K.roundRectHole(-tz / 2, -tz / 2, tz / 2, tz / 2, tz * 0.16))
      rim = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.01, bevelEnabled: false, curveSegments: 10 }), rimMat)
    } else {
      rim = new THREE.Mesh(new THREE.TorusGeometry(tz / 2 + 0.005, 0.01, 12, 96), rimMat)
      rim.position.z = 0.004
    }
    rim.castShadow = true
    g.add(rim)
    const a = posA(k)
    const [x, y] = P.clockXY(a, rN)
    g.position.set(x, y, ZF + 0.004)
    g.rotation.z = radial ? -a : 0
    clock.group.add(g)
    thumbs.push({ g, mesh, mat, a, x, y })
  }

  const step = String(cfg.step || 'tick')
  const eHand = step === 'tick' ? (x) => K.easeOutBack(x, 1.7) : step === 'glide' ? (x) => K.easeInOut(x) : (x) => K.clamp01(x)
  const eCam = step === 'sweep' ? (x) => K.clamp01(x) : (x) => K.easeInOut(x)
  function handA(t, ease) {
    let a = posA(0)
    for (let k = 1; k < marks.length; k += 1) {
      const m = marks[k]
      if (t <= m.at) break
      a = K.lerp(posA(k - 1), posA(k), ease(K.seg(t, m.at, m.end)))
    }
    return a
  }
  function popOf(k, t) {
    const m = marks[k]
    if (!m) return 0
    const last = k === marks.length - 1
    // 匀速扫：经过的那一下鼓起来再落回去（最后一张鼓起来就不落了）
    if (step === 'sweep') return last && t >= m.end ? 1 : Math.exp(-Math.pow((t - m.end) / 0.22, 2))
    const up = K.easeOutBack(K.seg(t, m.end - 0.05, m.end + 0.26), 1.6)
    const down = last ? 0 : K.easeInOut(K.seg(t, m.hold - 0.05, m.hold + 0.25))
    return up * (1 - down)
  }

  const rC = rN - tz * 0.12
  const sF = fitS(tz * 0.98, tz * 0.72, A)
  const sOver = (1.16 * RB) / Math.min(1, A)
  const tiltF = cfg.cam === 'tilt' ? 0.55 : 0
  function follow(t) {
    const a = handA(t, eCam)
    const [x, y] = P.clockXY(a, rC)
    return rig(x, y, sF, radial ? -a : 0, tiltF, 0)
  }
  function rigAt(t) {
    const m0 = marks[0]
    let r = t < m0.end ? mixRig(rig(0, 0, sOver, 0, tiltF * 0.4, 0), follow(m0.end), K.easeInOut(K.seg(t, 0.05, m0.end))) : follow(t)
    if (t >= fin.at) {
      if (full) r.s *= 1 - 0.1 * K.easeIn(K.seg(t, fin.at, fin.end))
      else r = mixRig(r, holdRig(sOver, Boolean(plan.title), nearestTurn(r.roll)), K.easeInOut(K.seg(t, fin.at, fin.at + (fin.end - fin.at) * 0.85)))
    }
    return r
  }

  let finalPose = { cx: 0, cy: 0, cz: 0, up: Math.PI / 2, s: 1 }
  function update(t) {
    const sec = handA(t, eHand)
    clock.setHands((10 + 9 / 60) * 30 * DEG, 54 * DEG, sec)
    clock.trail.visible = false
    thumbs.forEach((th, k) => {
      const p = popOf(k, t)
      const sc = 1 + 0.16 * p
      th.g.scale.setScalar(sc)
      th.g.position.z = ZF + 0.004 + 0.035 * p
      if (k === marks.length - 1) finalPose = { cx: th.x, cy: th.y, cz: th.g.position.z, up: radial ? Math.PI / 2 - th.a : Math.PI / 2, s: sc }
    })
  }
  const last = thumbs[marks.length - 1] || thumbs[thumbs.length - 1]
  return {
    update,
    rig: rigAt,
    fx: () => ({}),
    final: {
      kind: 'rect',
      m: last.mat.userData.m,
      item: () => ({ center: new THREE.Vector3(finalPose.cx, finalPose.cy, finalPose.cz), up: finalPose.up, w: tz * finalPose.s, h: tz * finalPose.s, r: (square ? tz * 0.16 : tz / 2) * finalPose.s })
    }
  }
}

// ── 表盘换画 ───────────────────────────────────────────────────────

function faceAct(J) {
  const { scene, A, cfg, plan, media, fin, full } = J
  const { ZF, TIP, RB } = P.GEO
  const look = P.lookOf(cfg.clock)
  const wipe = String(cfg.wipe || 'wipe')
  const double = wipe === 'double'
  const back = wipe === 'back'
  const soft = wipe === 'soft'
  const clock = P.makeClock(J, look, { hands: cfg.hands, double, fade: true })
  scene.add(clock.group)
  const marks = plan.marks
  const mediaK = (k) => media[((marks[k] ? marks[k].media : k) % media.length + media.length) % media.length]
  const sRest = (1.14 * RB) / Math.min(1, A)
  // 表盘里的画面平时按表盘那个正方形 cover（露得多）；结尾表圈撑开时一路换成「镜头正对、画面半高 = sRest」那一屏的 cover，
  // 撑满的那一刻正好就是整屏画面（接下一段不跳）
  const rectW = 2 * sRest * A
  const rectH = 2 * sRest
  let irisE = 0
  const fit = (mat, m, sc = 1) => {
    P.setMedia(mat, m)
    P.fitRect(mat, 0, 0, K.lerp(2 * TIP, rectW, irisE), K.lerp(2 * TIP, rectH, irisE), Math.PI / 2, sc, m)
  }
  const baseMat = P.mediaMat(mediaK(0))
  const base = new THREE.Mesh(new THREE.CircleGeometry(TIP, 180), baseMat)
  base.position.z = ZF + 0.002
  base.receiveShadow = true
  base.visible = false
  clock.group.add(base)
  const tops = (double ? [Math.PI / 2, -Math.PI / 2] : [Math.PI / 2]).map((start) => {
    const mat = P.mediaMat(mediaK(0), { sector: true, soft })
    const u = mat.userData.u
    u.uStart.value = start
    u.uDir.value = back ? 1 : -1
    u.uSpan.value = double ? Math.PI + 0.003 : TAU + 0.01
    u.uFeather.value = soft ? 0.75 : 0
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(TIP, 180), mat)
    mesh.position.z = ZF + 0.004
    mesh.receiveShadow = true
    mesh.visible = false
    mesh.renderOrder = 2
    clock.group.add(mesh)
    return { mesh, mat }
  })
  if (back) clock.trail.scale.x = -1
  const per = double ? Math.PI : TAU
  const sg = back ? -1 : 1
  const eSweep = (u) => 0.3 * K.clamp01(u) + 0.7 * K.smooth(u)

  /** 这一刻：第几张在扫（k）、扫到哪（e：0..1）、扫完了没有 */
  function stateAt(t) {
    let k = -1
    for (let i = 0; i < marks.length; i += 1) if (t >= marks[i].at) k = i
    if (k < 0) return { k: -1, e: 0, done: true }
    const m = marks[k]
    return { k, e: eSweep(K.seg(t, m.at, m.end)), done: t >= m.end, since: t - m.end }
  }
  const fd = Math.max(0.1, fin.end - fin.at)
  const kEnd = ((sRest * Math.sqrt(1 + A * A)) / TIP) * 1.08
  const iris = (t) => (full && t >= fin.at ? K.easeInOut(K.seg(t, fin.at + fd * 0.3, fin.at + fd * 0.86)) : 0)

  function update(t) {
    const st = stateAt(t)
    irisE = iris(t)
    const sc = K.lerp(1, kEnd, irisE)
    clock.group.scale.set(sc, sc, 1)
    // 底下那张（扫完的）+ 上面在扫的那张
    if (st.k < 0) base.visible = false
    else {
      const showK = st.done ? st.k : st.k - 1
      base.visible = showK >= 0
      if (showK >= 0) fit(baseMat, mediaK(showK), sc)
    }
    for (const tp of tops) {
      const on = st.k >= 0 && !st.done && wipe !== 'cut'
      tp.mesh.visible = on
      if (on) {
        fit(tp.mat, mediaK(st.k), sc)
        tp.mat.userData.u.uReveal.value = st.e * (double ? Math.PI : TAU) + (soft ? 0.75 * st.e : 0)
      }
    }
    // 秒针：每张转一圈（双头针半圈），扫完冲过头一点再回来
    let turns = st.k < 0 ? 0 : st.k + st.e
    if (st.k >= 0 && st.done) turns = st.k + 1 + (0.035 * Math.exp(-st.since * 9) * Math.sin(st.since * 26)) / per
    const sec = sg * turns * per
    const fly = cfg.time === 'fly'
    const H0 = (10 + 9 / 60) * 30 * DEG
    const M0 = 54 * DEG
    clock.setHands(H0 + (fly ? sg * turns * (TAU / 12) : 0), M0 + (fly ? sg * turns * TAU : 0), sec)
    const swing = st.k >= 0 && !st.done
    clock.trailMat.opacity = swing ? 0.5 * K.bump(st.e * 0.9 + 0.05) : 0
    clock.trail.visible = clock.trailMat.opacity > 0.002 && iris(t) < 0.01
    // 结尾：指针 / 反光淡掉，表圈往外撑开
    const fade = 1 - K.seg(t, fin.at + fd * 0.3, fin.at + fd * 0.5) * (full ? 1 : 0)
    for (const m of clock.handMats) {
      m.opacity = fade
      m.visible = fade > 0.002
    }
    clock.cap.visible = clock.cap2.visible = fade > 0.002
    clock.glareMat.opacity = (look.glare ?? 0.1) * fade
  }

  const tiltOn = cfg.cam === 'tilt'
  function rigAt(t) {
    const kk = K.seg(t, 0, fin.at)
    let r = tiltOn ? rig(0, 0, sRest * 1.05, 0, 0.45, -0.6 + 1.2 * kk) : rig(0, 0, sRest * (1.035 - 0.05 * K.smooth(kk)), 0, 0, 0)
    if (t >= fin.at) {
      const to = full ? rig(0, 0, sRest) : holdRig(sRest, Boolean(plan.title))
      to.az = r.az
      r = mixRig(r, to, K.easeInOut(K.seg(t, fin.at, fin.at + fd * (full ? 0.42 : 0.9))))
    }
    return r
  }
  function fx(t) {
    if (wipe !== 'cut') return {}
    let flash = 0
    for (const m of marks) if (t >= m.end) flash = Math.max(flash, 0.32 * Math.exp(-(t - m.end) * 14))
    return { flash }
  }
  return { update, rig: rigAt, fx, final: { kind: 'self', m: mediaK(marks.length - 1) } }
}

// ── 拨轮 ───────────────────────────────────────────────────────────

function dialAct(J) {
  const { scene, A, cfg, plan, media, fin, full } = J
  const wl = P.wheelOf(cfg.wheel)
  const lay = plan.layout || {}
  const holesN = Number(lay.holes) || 10
  const stepDeg = Number(lay.step) || 29
  const S0 = (Number(lay.stop) || 128) * DEG
  const gapDeg = Number(lay.gap) || 58
  const order = Array.isArray(lay.order) && lay.order.length === holesN ? lay.order.map(Number) : Array.from({ length: holesN }, (_, i) => i)
  const turns = Number(lay.turns) || 1
  const marks = plan.marks
  const rH = 0.7
  const hd = { 6: 0.46, 8: 0.36, 10: 0.29, 12: 0.25 }[holesN] || 0.29
  const holeA = (i) => S0 - (gapDeg + i * stepDeg) * DEG
  const holes = Array.from({ length: holesN }, (_, i) => ({ a: holeA(i) }))
  const square = cfg.mask === 'square'
  const dial = P.makeDial(J, wl, { holes, rH, hd, mask: square ? 'square' : 'circle', stop: S0 })
  scene.add(dial.group)
  const Mu = Math.max(1, Math.min(media.length, holesN))
  const holeMedia = new Array(holesN).fill(0)
  for (let j = 0; j < holesN; j += 1) holeMedia[order[j]] = j % Mu
  for (const m of marks) holeMedia[m.slot] = m.media % Mu
  const si = hd - 0.03
  const inlays = holes.map((h, i) => {
    const m = media[holeMedia[i]]
    const mat = P.mediaMat(m)
    const geo = square ? P.roundRectGeo(si, si, si * 0.26) : new THREE.CircleGeometry(si / 2, 72)
    const mesh = new THREE.Mesh(geo, mat)
    P.fitRect(mat, 0, 0, si, si)
    const [x, y] = P.clockXY(h.a, rH)
    mesh.position.set(x, y, dial.zInlay)
    mesh.receiveShadow = true
    dial.wheel.add(mesh)
    return { mesh, mat, x, y }
  })

  const eDial = (x) => K.easeInOut(x)
  const eBack = (x) => {
    const u = K.clamp01(x)
    return u < 0.86 ? 1.012 * K.easeOut(u / 0.86) : 1 + 0.012 * (1 - K.smooth((u - 0.86) / 0.14))
  }
  /** 转轮转了多少（钟面角度弧度，顺时针为正） */
  function wheelAt(t) {
    for (let k = 0; k < marks.length; k += 1) {
      const m = marks[k]
      if (t < m.at) return 0
      const Dg = m.deg * DEG
      const rel = m.release ?? m.end
      if (t <= m.end) return Dg * eDial(K.seg(t, m.at, m.end))
      if (t <= rel) {
        const v = t - m.end
        return Dg - 0.02 * Math.exp(-v * 30) * Math.sin(v * 70)
      }
      const spins = m.hold > rel + 1e-4
      if (!spins) return Dg
      if (t < m.hold) return Dg - (Dg + turns * TAU) * eBack(K.seg(t, rel, m.hold))
    }
    return 0
  }
  const followRoll = cfg.follow !== 'pan'
  /** 镜头在圆上的哪儿（钟面角度）、画面转多少、拉远多少 */
  function camState(t) {
    let a = holeA(marks[0].slot)
    let roll = 0
    let zoom = 1
    for (let k = 0; k < marks.length; k += 1) {
      const m = marks[k]
      if (t < m.at) break
      const rel = m.release ?? m.end
      const Dg = m.deg * DEG
      if (t <= rel) {
        const phi = wheelAt(t)
        a = holeA(m.slot) + phi
        roll = followRoll ? -phi : 0
        break
      }
      a = S0
      roll = followRoll ? -Dg : 0
      if (m.hold <= rel + 1e-4) break
      const next = marks[k + 1]
      const u = K.seg(t, rel, m.hold)
      if (next && u > 0.55) {
        // 转轮开始慢下来：镜头沿着这一圈（走近路）挪到下一次拨的起点，路上稍微拉远一点
        const v = K.easeInOut(K.seg(u, 0.55, 1))
        const d = wrapPi(holeA(next.slot) - S0)
        a = S0 + d * v
        roll = followRoll ? K.lerp(-Dg, nearestTurn(-Dg), v) : 0
        zoom = 1 + 0.32 * K.bump(v)
      }
      if (t < m.hold) break
      if (next) {
        a = holeA(next.slot)
        roll = 0
      }
    }
    return { a, roll, zoom }
  }

  const sF = fitS(hd * 1.0, hd * 0.72, A)
  const sOver = (1.16 * 1.2) / Math.min(1, A)
  const tiltF = cfg.cam === 'tilt' ? 0.55 : 0
  function rigAt(t) {
    const st = camState(t)
    const [x, y] = P.clockXY(st.a, rH)
    let r = rig(x, y, sF * st.zoom, st.roll, tiltF, 0)
    const m0 = marks[0]
    if (t < m0.at) r = mixRig(rig(0, 0, sOver, 0, tiltF * 0.4, 0), r, K.easeInOut(K.seg(t, 0.05, m0.at)))
    if (t >= fin.at) {
      if (full) r.s *= 1 - 0.1 * K.easeIn(K.seg(t, fin.at, fin.end))
      else r = mixRig(r, holdRig(sOver, Boolean(plan.title), nearestTurn(r.roll)), K.easeInOut(K.seg(t, fin.at, fin.at + (fin.end - fin.at) * 0.85)))
    }
    return r
  }

  const lastM = marks[marks.length - 1]
  const lastIn = inlays[lastM.slot]
  let finalPose = { cx: 0, cy: 0, cz: 0, up: Math.PI / 2 }
  function update(t) {
    const phi = wheelAt(t)
    dial.wheel.rotation.z = -phi
    const [x, y] = P.clockXY(holeA(lastM.slot) + phi, rH)
    finalPose = { cx: x, cy: y, cz: dial.zInlay, up: Math.PI / 2 - phi }
  }
  function fx(t) {
    // 松手回转时镜头不动，转轮从底下飞快转过去：顺着切线拖一点运动模糊
    for (const m of marks) {
      const rel = m.release ?? m.end
      if (t > rel && t < m.hold) {
        const w = Math.abs(wheelAt(t) - wheelAt(t - 1 / 120)) * 120
        const r = rigAt(t)
        const st = camState(t)
        const b = blurOf(w * rH, Math.cos(st.a), -Math.sin(st.a), r.roll, r.s, A, 0.075)
        return b || {}
      }
    }
    return {}
  }
  return {
    update,
    rig: rigAt,
    fx,
    final: { kind: 'rect', m: lastIn.mat.userData.m, item: () => ({ center: new THREE.Vector3(finalPose.cx, finalPose.cy, finalPose.cz), up: finalPose.up, w: si, h: si, r: square ? si * 0.26 : si / 2 }) }
  }
}

export const ACTS = { sweep: sweepAct, numbers: numbersAct, face: faceAct, dial: dialAct }
