/**
 * intro3d-glass.js —— 玻璃球：实心真折射玻璃球 + 聚光灯，没有墙。
 * 场景只有：黑背景（看不见的灯箱只在玻璃里反射出来）、可选的地面（只有光池是亮的，往外自然黑掉）、
 * 中间那层（抠出来的人 / 一块片段面板）、一堆玻璃球（悬空 / 银色细杆 / 放在地上 / 细丝吊着）。
 * 球上可以带素材：一个永远正对镜头的圆形羽化遮罩（见 intro3d-glass-shader.js）。
 * 导演在 intro3d-glass-acts.js（环绕 / 平面光珠 / 隐形容器 / 侧面行走 / 穿越），摆法工具在 intro3d-glass-cast.js。
 *
 * 世界：镜头在 (0, 0, D) 正对原点（cfg.tilt 小角度俯拍 / 仰拍），z = 0 那一层画面高 2、宽 2A。
 * 导演接口：{ balls, update(t), cam?(t) → { pos, look }, finalePose?() → { pos, look }, handMedia?() }；
 * 这里统一做镜头（底座 + cfg.cam 的小动作）、结尾交接（through / into：镜头穿过玻璃球推到素材上，最后几帧是素材原样整屏）、地面影子。
 */
import * as THREE from 'three'
import * as K from './intro3d-kit.js'
import * as S from './intro3d-glass-shader.js'
import { ACTS } from './intro3d-glass-acts.js'

const V3 = THREE.Vector3
const UP = new V3(0, 1, 0)
/** 地面颜色 + 灯光颜色 */
const TONES = {
  grey: { floor: [0.5, 0.5, 0.52], spot: [1, 0.97, 0.92], env: [1, 0.98, 0.95] },
  warm: { floor: [0.58, 0.5, 0.42], spot: [1, 0.88, 0.72], env: [1, 0.9, 0.78] },
  cool: { floor: [0.42, 0.48, 0.58], spot: [0.86, 0.93, 1], env: [0.85, 0.92, 1] },
  ink: { floor: [0.14, 0.14, 0.16], spot: [1, 0.97, 0.92], env: [1, 0.98, 0.95] }
}
const TINTS = { clear: '#ffffff', aqua: '#cfeee8', amber: '#f2cf96', rose: '#f3cad6', smoke: '#a9adb3' }
const TILTS = { level: 0, high: 8, low: -6 }

/** 人像贴图的轮廓：按行分段，每段左右边界（0..1，从上往下）；读不出来就按一般半身像 */
function alphaBands(m, n = 20) {
  const fallback = [
    { y0: 0.12, y1: 0.42, x0: 0.3, x1: 0.7 },
    { y0: 0.42, y1: 1, x0: 0.06, x1: 0.94 }
  ]
  try {
    const src = m.still || m.el
    const W = 64
    const H = Math.round(K.clamp(64 / Math.max(0.1, m.aspect), 16, 220))
    const c = K.mkCanvas(W, H)
    const g = c.getContext('2d', { willReadFrequently: true })
    g.drawImage(src, 0, 0, W, H)
    const d = g.getImageData(0, 0, W, H).data
    const bands = []
    for (let b = 0; b < n; b += 1) {
      const r0 = Math.floor((b * H) / n)
      const r1 = Math.max(r0 + 1, Math.floor(((b + 1) * H) / n))
      let x0 = W
      let x1 = -1
      for (let y = r0; y < r1; y += 1) {
        for (let x = 0; x < W; x += 1) {
          if (d[(y * W + x) * 4 + 3] > 70) {
            if (x < x0) x0 = x
            if (x > x1) x1 = x
          }
        }
      }
      if (x1 >= x0) bands.push({ y0: r0 / H, y1: r1 / H, x0: x0 / W, x1: (x1 + 1) / W })
    }
    return bands.length ? bands : fallback
  } catch (err) {
    return fallback
  }
}

export async function buildGlass(ctx) {
  const { A, plan, media, seed, fov, D } = ctx
  const cfg = ctx.cfg
  const P = ctx.P
  const total = Number(plan.total) || 6
  const marks = Array.isArray(plan.marks) && plan.marks.length ? plan.marks : [{ at: 0.4, end: 0.8, hold: total - 1.5, media: 0 }]
  const B = plan.beats || {}
  const finale = String(cfg.finale || 'hold')
  const spread = B.spread || { at: Math.max(0, total - 1.3), end: Math.max(0, total - 0.12) }
  const setup = B.setup || { at: 0, end: marks[0].at }
  const seq = ACTS[cfg.seq] ? String(cfg.seq) : 'ring'
  const personIdx = Number.isInteger(P.personIndex) && P.personIndex >= 0 && P.personIndex < media.length ? P.personIndex : -1
  const person = personIdx >= 0 ? media[personIdx] : null
  const clips = media.filter((m, i) => i !== personIdx)
  const portrait = A < 1
  ctx.titleMode = 'rise'
  ctx.titlePos = 'lower'
  ctx.titleFont = ctx.titleFont || 'serif'

  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#000000')
  const camera = new THREE.PerspectiveCamera(fov, A, 0.02, 120)
  scene.add(camera)
  const TH = Math.tan((fov * Math.PI) / 360)

  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)
  blank.needsUpdate = true
  const SU = S.makeSceneUniforms(blank)
  SU.uRes.value.set(ctx.W || 1920, ctx.H || 1080)
  const tone = TONES[String(cfg.tone)] || TONES.grey
  SU.uAlbedo.value.setRGB(...tone.floor)
  SU.uSpotCol.value.setRGB(...tone.spot)
  SU.uEnvCol.value.setRGB(...tone.env)

  // ── 素材分工：front = 正对镜头的那段（片段面板）；球上的素材 = 剩下的（只有一段就共用）──
  const front = cfg.front && clips.length ? clips[0] : null
  const ballClips = front ? (clips.length > 1 ? clips.slice(1) : clips.slice(0, 1)) : clips

  // ── 镜头底座：完全正对；tilt 小角度俯拍 / 仰拍（绕看的那一点转）──
  const base = { pos: new V3(0, 0, D), look: new V3(0, 0, 0) }
  const tiltDeg = TILTS[String(cfg.tilt)] ?? 0
  const setTilt = (deg, look = base.look.clone(), dist = D) => {
    const a = (deg * Math.PI) / 180
    base.look.copy(look)
    base.pos.set(look.x, look.y + Math.sin(a) * dist, look.z + Math.cos(a) * dist)
    delete base.__b
  }
  setTilt(tiltDeg)
  const basis = (pose) => {
    const f = pose.look.clone().sub(pose.pos).normalize()
    const r = new V3().crossVectors(f, UP).normalize()
    const u = new V3().crossVectors(r, f)
    return { o: pose.pos, f, r, u }
  }
  /** 世界 → 画面（sx ∈ [-A, A]、sy ∈ [-1, 1]）；k = 这个深度一个世界单位在画面上多长 */
  function proj(x, y, z, pose = base) {
    const b = pose.__b || (pose.__b = basis(pose))
    const vx = x - b.o.x
    const vy = y - b.o.y
    const vz = z - b.o.z
    const d = vx * b.f.x + vy * b.f.y + vz * b.f.z
    const dd = Math.max(1e-3, d) * TH
    return { sx: (vx * b.r.x + vy * b.r.y + vz * b.r.z) / dd, sy: (vx * b.u.x + vy * b.u.y + vz * b.u.z) / dd, k: 1 / dd, d }
  }
  /** 画面 (sx, sy) → 深度平面 z 上的世界点 */
  function unproj(sx, sy, z, pose = base) {
    const b = pose.__b || (pose.__b = basis(pose))
    const dir = b.f.clone().addScaledVector(b.r, sx * TH).addScaledVector(b.u, sy * TH)
    const t = (z - b.o.z) / (Math.abs(dir.z) > 1e-6 ? dir.z : -1e-6)
    return b.o.clone().addScaledVector(dir, t)
  }
  const camMode = String(cfg.cam || 'still')
  /** cfg.cam 的小动作：k = 0..1 走到哪了（drift 用 t） */
  function modePose(k, t) {
    const pos = base.pos.clone()
    const look = base.look.clone()
    if (camMode === 'push') pos.copy(look).add(base.pos.clone().sub(base.look).multiplyScalar(K.lerp(1.04, 0.86, k)))
    else if (camMode === 'drift') {
      const dx = 0.12 * Math.sin(t * 0.55)
      pos.x += dx
      look.x += dx * 0.6
    } else if (camMode === 'arc') {
      const v = base.pos.clone().sub(base.look)
      v.applyAxisAngle(UP, K.lerp(-7, 7, k) * K.DEG)
      pos.copy(base.look).add(v)
    } else if (camMode === 'pull') pos.copy(look).add(base.pos.clone().sub(base.look).multiplyScalar(K.lerp(0.9, 1.05, k)))
    return { pos, look }
  }
  function checkPoses() {
    const out = [{ pos: base.pos.clone(), look: base.look.clone() }]
    if (camMode === 'drift') out.push(modePose(0, Math.PI / 1.1), modePose(0, -Math.PI / 1.1))
    else if (camMode !== 'still') out.push(modePose(0, 0), modePose(1, 0))
    return out
  }

  // ── 中间那层：抠出来的人（受聚光灯照）/ 正对镜头的片段面板（front）──
  const mid = { on: false, kind: '' }
  const midMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), S.midMaterial(SU))
  midMesh.renderOrder = 5
  midMesh.visible = false
  scene.add(midMesh)
  mid.set = (x, yb, z, h, w) => {
    mid.rect = { x, yb, z, w, h }
    midMesh.position.set(x, yb + h / 2, z)
    midMesh.scale.set(w, h, 1)
    SU.uPRect.value.set(x, yb + h / 2, w / 2, h / 2)
    SU.uPZ.value = z
  }
  /** 人：half = 半身（下边缘在画面外）/ full = 全身（脚在画面里，有地面时站在地上） */
  let region = null
  let floorY = -1.25
  if (person && cfg.mid === 'person') {
    mid.on = true
    mid.kind = 'person'
    mid.m = person
    const bands=ctx.P.timelineBands
    mid.bands = Array.isArray(bands)&&bands.length&&bands.length<=64&&bands.every(b=>
      b.x0>=0&&b.x1<=1&&b.x1>b.x0&&b.y0>=0&&b.y1<=1&&b.y1>b.y0)?bands:alphaBands(person)
    ctx.timelineBands=mid.bands
    const tf = mid.bands[0].y0
    const bf = mid.bands[mid.bands.length - 1].y1
    const wMax = Math.max(...mid.bands.map((b) => b.x1 - b.x0))
    const last = mid.bands[mid.bands.length - 1]
    const autoFull = bf < 0.985 || (last.x1 - last.x0) / Math.max(1e-3, wMax) < 0.55
    const body = String(cfg.body || P.personBody || 'auto')
    const full = body === 'full' || (body !== 'half' && autoFull)
    mid.full = full
    SU.uPOn.value = 1
    SU.uPTex.value = person.tex
    SU.uPMode.value = 0
    SU.uPCover.value.set(1, 1, 0, 0)
    midMesh.visible = true
    const zP = 0
    if (full) {
      // 全身：头到脚占画面 82%（竖屏 70%，留出两边）
      const span = portrait ? 1.4 : 1.64
      const h = span / Math.max(0.3, bf - tf)
      const feet = -span / 2 - 0.02
      mid.set(0, feet - (1 - bf) * h, zP, h, h * person.aspect)
      floorY = feet
      region = { yLow: feet + span * 0.12, yHigh: feet + span * 0.86, yHead: feet + span, yFeet: feet }
    } else {
      // 半身：下边缘在画面外（几个镜头位置里最低的那条下沿再往下一点）
      const topY = portrait ? 0.4 : 0.6
      let bottom = -1.02
      for (const ps of checkPoses()) for (const tt of [0, 1]) bottom = Math.min(bottom, unproj(0, -1, zP, tt ? ps : base).y - 0.06)
      const h = (topY - bottom) / Math.max(0.3, 1 - tf)
      const w = h * person.aspect
      // 竖屏窄：人最多占画面宽度的七成（两边留出转的地方）
      const k = portrait && w > 0.8 ? 0.8 / w : 1
      mid.set(0, bottom, zP, h * k, w * k)
      const yTop = bottom + h * k * (1 - tf)
      // 中间区域：胸口到腰（半身像下面是画框，不贴着画框下沿转）
      region = { yLow: portrait ? -0.7 : -0.62, yHigh: yTop - h * k * 0.2, yHead: yTop, yFeet: bottom }
      floorY = Math.min(-1.25, bottom - 0.05)
    }
    region.halfW = (wMax * mid.rect.w) / 2
  } else if (front) {
    mid.on = true
    mid.kind = 'front'
    mid.m = front
    SU.uPOn.value = 1
    SU.uPTex.value = front.tex
    SU.uPMode.value = 1
    midMesh.visible = true
    const hh = portrait ? 0.42 : 0.36
    mid.set(0, -hh, 0, hh * 2, hh * 2 * A)
    SU.uPCover.value.copy(K.coverVec(front.aspect, A, front.focus))
  }
  if (!region) region = { yLow: -0.75, yHigh: 0.75, yHead: 0.9, yFeet: -0.9, halfW: 0.35 }
  mid.worldBands = () => {
    if (!mid.on) return []
    const { x, yb, w, h } = mid.rect
    if (mid.kind === 'front') return [{ x0: x - w / 2, x1: x + w / 2, y0: yb, y1: yb + h }]
    const yTop = yb + h
    return mid.bands.map((b) => ({ x0: x + (b.x0 - 0.5) * w, x1: x + (b.x1 - 0.5) * w, y0: yTop - b.y1 * h, y1: yTop - b.y0 * h }))
  }

  // ── 地面（可选）：只有聚光灯照到的那一圈亮，往外自然黑掉 ──
  const floorOn = cfg.floor === 'on' || cfg.floor === true
  if (cfg.floorY !== undefined) floorY = Number(cfg.floorY)
  SU.uFloorOn.value = floorOn ? 1 : 0
  SU.uFloorY.value = floorY
  let floorMesh = null
  if (floorOn) {
    floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), S.floorMaterial(SU))
    floorMesh.rotation.x = -Math.PI / 2
    floorMesh.position.set(0, floorY, -10)
    scene.add(floorMesh)
  }

  // ── 零件：镀铬细杆 / 吊丝 / 底座 ──
  const chrome = S.chromeMaterial(SU)
  const geo = {
    sphere: new THREE.SphereGeometry(1, 96, 64),
    rod: new THREE.CylinderGeometry(1, 1, 1, 14),
    cup: new THREE.CylinderGeometry(1, 0.25, 1, 28, 1, true),
    ring: new THREE.TorusGeometry(1, 0.08, 10, 48).rotateX(Math.PI / 2),
    disc: new THREE.CylinderGeometry(1, 1, 1, 40)
  }
  /** 支架：rod 细杆 + 托杯 + 底座（落在地上）/ hang 细丝往上吊（出画）+ 小吊环 */
  function makeStand(mount) {
    const g = new THREE.Group()
    scene.add(g)
    const parts = {}
    const add = (k, gm) => {
      const m = new THREE.Mesh(gm, chrome)
      g.add(m)
      parts[k] = m
    }
    if (mount === 'rod') {
      add('rod', geo.rod)
      add('cup', geo.cup)
      add('ring', geo.ring)
      add('base', geo.disc)
    } else if (mount === 'hang') {
      add('rod', geo.rod)
      add('ring', geo.ring)
    }
    const st = {
      g,
      ao: 0,
      update(x, y, z, r, vis, seat) {
        g.visible = vis && r > 1e-4
        if (!g.visible) return
        const ys = seat ?? y
        if (mount === 'rod') {
          const ringY = ys - r * 0.954
          parts.ring.position.set(x, ringY, z)
          parts.ring.scale.setScalar(r * 0.3)
          const cupH = r * 0.16
          parts.cup.position.set(x, ringY - cupH / 2, z)
          parts.cup.scale.set(r * 0.3, cupH, r * 0.3)
          const yTop = ringY - cupH
          const len = yTop - floorY
          const rr = K.clamp(r * 0.035, 0.0045, 0.012)
          parts.rod.visible = len > 0.003
          parts.rod.position.set(x, (yTop + floorY) / 2, z)
          parts.rod.scale.set(rr, Math.max(0.001, len), rr)
          const br = K.clamp(r * 0.32, 0.045, 0.15)
          parts.base.visible = floorOn
          parts.base.position.set(x, floorY + 0.006, z)
          parts.base.scale.set(br, 0.012, br)
          st.ao = floorOn ? br * 1.5 : 0
        } else if (mount === 'hang') {
          const topY = y + r * 0.99
          parts.ring.position.set(x, topY, z)
          parts.ring.scale.setScalar(r * 0.16)
          const len = 8 - topY
          parts.rod.position.set(x, topY + len / 2, z)
          parts.rod.scale.set(0.0032, len, 0.0032)
        }
      }
    }
    return st
  }

  const balls = []
  const tintCol = TINTS[String(cfg.tint)] || TINTS.clear
  const J = {
    THREE, K, S, scene, camera, A, D, fov, TH, cfg, seq, marks, B, total, setup, spread, finale, media, clips, front, ballClips, person, mid, SU, seed,
    rnd: K.rng(seed + 1777), portrait, floorOn, floorY, region, blank, balls, base, chrome, geo,
    proj, unproj, checkPoses, setTilt,
    /** 支架顶高 h（rod = 杆长）时球心在哪；floor = 放在地上 */
    restY(mount, r, h = 0) {
      if (mount === 'rod') return floorY + Math.max(0, h) + r * 1.114
      return floorY + r
    },
    /** 地面换个高度（没有人的风格：让摆的东西落在画面里合适的位置） */
    setFloorY(y) {
      floorY = y
      J.floorY = y
      SU.uFloorY.value = y
      if (floorMesh) floorMesh.position.y = y
    },
    /** 换镜头底座 */
    setBase(pos, look) {
      base.pos.copy(pos)
      base.look.copy(look)
      delete base.__b
    },
    /** 聚光灯对准 (x, z) 那一片，光圈半径 R（外面很快就黑了）；灯在前上方 */
    spot(x, z, R, o = {}) {
      const aim = new V3(x, o.y ?? floorY, z)
      const pos = new V3(x * 0.85, (o.y ?? floorY) + 4.6, z + (o.back ?? 2.4))
      SU.uSpotAim.value.copy(aim)
      SU.uSpotPos.value.copy(pos)
      const dir = aim.clone().sub(pos)
      const d = dir.length()
      SU.uSpotDir.value.copy(dir.normalize())
      const out = Math.atan((R * 1.25) / d)
      SU.uSpotCosOut.value = Math.cos(out)
      SU.uSpotCosIn.value = Math.cos(out * 0.18)
    },
    /** 一根直的镀铬细杆（a → b），之后 mesh.userData.set(a, b, r) 改 */
    rod(a, b, radius = 0.006) {
      const mesh = new THREE.Mesh(geo.rod, chrome)
      scene.add(mesh)
      const set = (p, q, rr = radius) => {
        const len = p.distanceTo(q)
        mesh.visible = len > 1e-4
        mesh.position.copy(p).add(q).multiplyScalar(0.5)
        mesh.scale.set(rr, Math.max(1e-4, len), rr)
        if (len > 1e-6) mesh.quaternion.setFromUnitVectors(UP, q.clone().sub(p).normalize())
      }
      set(a, b)
      mesh.userData.set = set
      return mesh
    },
    /**
     * 一颗实心玻璃球：mount = none 悬空 / rod 银色细杆 / floor 放在地上 / hang 细丝吊着
     */
    ball(o = {}) {
      const mount = o.mount || 'none'
      const mat = S.glassMaterial(SU, blank, { tint: o.tint || tintCol, ior: o.ior })
      const mesh = new THREE.Mesh(geo.sphere, mat)
      mesh.renderOrder = 1
      scene.add(mesh)
      const stand = mount === 'rod' || mount === 'hang' ? makeStand(mount) : null
      const b = {
        mesh,
        mat,
        mount,
        stand,
        x: 0,
        y: 0,
        z: 0,
        r: 0,
        vis: false,
        place(x, y, z, r, seat) {
          b.x = x
          b.y = y
          b.z = z
          b.r = r
          b.vis = r > 1e-4
          mesh.visible = b.vis
          mesh.position.set(x, y, z)
          mesh.scale.setScalar(Math.max(1e-4, r))
          if (stand) stand.update(x, y, z, r, b.vis, seat)
        },
        /** 球上的圆形素材遮罩（永远正对镜头）：mosaic = 整幅画面在这颗球位置的那一块；zoom < 1 只取 focus 附近 */
        setMask(m, mo = {}) {
          const u = mat.uniforms
          u.uMaskOn.value = 1
          u.uMTex.value = m.tex
          const zoom = K.clamp(mo.zoom ?? 1, 0.2, 1)
          const cv = K.coverVec(m.aspect, mo.mosaic ? A : 1, m.focus)
          if (!mo.mosaic && zoom < 1) {
            const f = m.focus || [0.5, 0.45]
            const w = cv.x * zoom
            const h = cv.y * zoom
            cv.set(w, h, K.clamp(f[0] - w / 2, 0, 1 - w), K.clamp(1 - f[1] - h / 2, 0, 1 - h))
          }
          u.uMCover.value.copy(cv)
          u.uMMosaic.value = mo.mosaic ? 1 : 0
          u.uMRad.value = mo.rad ?? 0.72
          u.uMFeather.value = mo.feather ?? 0.32
        },
        /** 这颗只折射它自己身后的一块素材板（一整张倒着的画面） */
        setLocal(m, size = 1.45, zoom = 1) {
          const a = Math.max(0.2, m.aspect)
          const u = mat.uniforms
          u.uLTex.value = m.tex
          u.uLSize.value.set(size * Math.max(1, a), size * Math.max(1, 1 / a))
          const f = m.focus || [0.5, 0.45]
          const z = K.clamp(zoom, 0.2, 1)
          u.uLCover.value.set(z, z, K.clamp(f[0] - z / 2, 0, 1 - z), K.clamp(1 - f[1] - z / 2, 0, 1 - z))
          u.uLocalOn.value = 1
        },
        /** 球上素材的亮度 */
        light(k) {
          mat.uniforms.uMGain.value = k
        }
      }
      balls.push(b)
      return b
    }
  }

  const dir = ACTS[seq](J)

  // ── 镜头 ──
  const throughMedia = finale !== 'hold' ? (dir.handMedia ? dir.handMedia() : finale === 'through' && front ? front : null) : null
  const endPose = throughMedia ? (dir.finalePose ? dir.finalePose() : mid.kind === 'front' ? { pos: new V3(mid.rect.x, mid.rect.yb + mid.rect.h / 2, mid.rect.z + D * (mid.rect.h / 2)), look: new V3(mid.rect.x, mid.rect.yb + mid.rect.h / 2, mid.rect.z) } : null) : null
  function camAt(t) {
    let c = typeof dir.cam === 'function' ? dir.cam(t) : null
    if (!c) c = modePose(K.smooth(K.seg(t, 0, spread.at)), t)
    if (endPose && t > spread.at) {
      const e = K.easeInOut(K.seg(t, spread.at, spread.at + (spread.end - spread.at) * 0.82))
      c = { pos: c.pos.clone().lerp(endPose.pos, e), look: c.look.clone().lerp(endPose.look, e) }
    }
    return c
  }

  // ── 结尾交接：素材整屏 ──
  let hand = null
  if (throughMedia && endPose) {
    const hH = 2 * TH
    hand = K.fullscreenPlane(hH * A, hH, K.mediaTex(throughMedia, A))
    hand.position.set(0, 0, -1)
    hand.material.depthTest = false
    camera.add(hand)
  }

  // ── 地面影子 + 焦散 ──
  const spotCone = (x, y, z) => {
    const sp = SU.uSpotPos.value
    const sd = SU.uSpotDir.value
    const vx = x - sp.x
    const vy = y - sp.y
    const vz = z - sp.z
    const l = Math.hypot(vx, vy, vz) || 1
    const c = (vx * sd.x + vy * sd.y + vz * sd.z) / l
    const u = K.clamp01((c - SU.uSpotCosOut.value) / Math.max(1e-6, SU.uSpotCosIn.value - SU.uSpotCosOut.value))
    const s = u * u * (3 - 2 * u)
    return s * s
  }
  function updateShadows() {
    if (!floorOn) return
    const sp = SU.uSpotPos.value
    const sh = []
    const ca = []
    for (const b of balls) {
      if (!b.vis || b.r < 1e-3 || b.y - b.r < floorY - 0.01) continue
      const cone = spotCone(b.x, b.y, b.z)
      if (cone < 0.002) continue
      const t = (sp.y - floorY) / Math.max(0.05, sp.y - b.y)
      const px = sp.x + (b.x - sp.x) * t
      const pz = sp.z + (b.z - sp.z) * t
      const rad = b.r * t
      const imp = cone + b.r
      sh.push({ x: px, z: pz, r: rad, w: 0.5, imp })
      const dist = Math.hypot(px - b.x, floorY - b.y, pz - b.z)
      const f = 1.5 * b.r
      const rc = K.clamp((b.r * Math.abs(dist - f)) / f, 0.16 * b.r, rad * 0.55)
      ca.push({ x: px, z: pz, r: rc, w: Math.min(1.8, 0.62 * (b.r / rc) ** 2) * cone, imp })
      if (b.y - b.r - floorY < 0.04) sh.push({ x: b.x, z: b.z, r: b.r * 0.62, w: 0.55, imp: imp + 0.5 })
      if (b.stand && b.stand.ao > 0 && b.stand.g.visible) sh.push({ x: b.x, z: b.z, r: b.stand.ao, w: 0.35, imp: imp * 0.5 })
    }
    sh.sort((a, b) => b.imp - a.imp)
    ca.sort((a, b) => b.imp - a.imp)
    const n1 = Math.min(S.MAX_SHADOWS, sh.length)
    const n2 = Math.min(S.MAX_SHADOWS, ca.length)
    for (let i = 0; i < n1; i += 1) SU.uShadows.value[i].set(sh[i].x, sh[i].z, Math.max(1e-3, sh[i].r), sh[i].w)
    for (let i = 0; i < n2; i += 1) SU.uCaust.value[i].set(ca[i].x, ca[i].z, Math.max(1e-3, ca[i].r), ca[i].w)
    SU.uShadowN.value = n1
    SU.uCaustN.value = n2
  }

  function update(t) {
    dir.update(t)
    if (mid.on && mid.kind === 'front' && dir.frontAlpha) SU.uPAlpha.value = dir.frontAlpha(t)
    updateShadows()
    const c = camAt(t)
    camera.position.copy(c.pos)
    camera.up.set(0, 1, 0)
    camera.lookAt(c.look)
    camera.updateMatrixWorld()
    // 自检：两颗球在空间里穿进对方了没有（任何风格都不许）；平面类风格再查画面上叠没叠
    if (P.__checkOverlap) {
      const vis = balls.filter((b) => b.vis && b.r > 1e-3)
      let hit = 0
      let worst = 0
      for (let i = 0; i < vis.length; i += 1) {
        for (let j = i + 1; j < vis.length; j += 1) {
          const a = vis[i]
          const b = vis[j]
          const o = (a.r + b.r - Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)) / Math.min(a.r, b.r)
          if (o > 0.01) {
            hit += 1
            worst = Math.max(worst, o)
          }
        }
      }
      if (hit) console.error(`INTERSECT t=${t.toFixed(2)} pairs=${hit} worst=${worst.toFixed(2)}`)
      if (dir.flat && t < spread.at) {
        const cp = camera.position
        const pose = { pos: cp.clone(), look: c.look.clone() }
        const dirs = vis
          .filter((b) => {
            const q = proj(b.x, b.y, b.z, pose)
            const rad = b.r * q.k
            return q.d > 0 && Math.abs(q.sx) < A + rad && Math.abs(q.sy) < 1 + rad
          })
          .map((b) => {
            const v = new V3(b.x - cp.x, b.y - cp.y, b.z - cp.z)
            const d = v.length()
            return { v: v.multiplyScalar(1 / d), a: Math.asin(Math.min(1, b.r / d)) }
          })
        let n = 0
        let w = 0
        for (let i = 0; i < dirs.length; i += 1) {
          for (let j = i + 1; j < dirs.length; j += 1) {
            const ang = Math.acos(K.clamp(dirs[i].v.dot(dirs[j].v), -1, 1))
            const o = (dirs[i].a + dirs[j].a - ang) / Math.min(dirs[i].a, dirs[j].a)
            if (o > 0.02) {
              n += 1
              w = Math.max(w, o)
            }
          }
        }
        if (n) console.error(`OVERLAP t=${t.toFixed(2)} pairs=${n} worst=${w.toFixed(2)}`)
      }
    }
    let endK = 0
    if (hand) {
      const k = K.seg(t, spread.at, spread.end)
      hand.material.opacity = K.easeInOut(K.seg(k, dir.handFrom ?? 0.82, 1))
      hand.visible = hand.material.opacity > 0.001
      endK = K.seg(k, 0.5, 1)
    }
    return { vignette: 0.42 * (1 - endK), grain: 0 }
  }
  return { scene, camera, update, fadeIn: cfg.open !== 'cut' }
}
