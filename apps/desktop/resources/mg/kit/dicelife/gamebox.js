/**
 * 骰子人生 —— 游戏盒：一只封闭的漆木盒子（桌上左边那个）。
 *   盒盖：正中（槽的正上方）一个圆洞，洞里是一扇光圈快门门，门上写主题字 —— 顶部相机最先拍到的就是它；
 *   盒里前半截：一个「槽」（平底 + 四分之一圆的弧形内壁），槽口一圈凸起的环形炮台，大炮摆在炮台上；
 *   盒里后半截：老虎机、胶片机（由导演摆）。盒里有自己的灯，盒外看就是一只黑漆铜边的盒子。
 *
 * 局部坐标：槽中心是原点，槽底 y = 0，盒里台面 y = pan.rw；前方 +z，后方 -z。
 *
 *   const box = createGameBox(THREE, { pan, title: '骰子人生' })
 *   box.setIris(open)   // 0 = 关着，1 = 全开
 */
import { TAU, canvasTex, feltTex, woodTex, mats, shadowAll, FONTS, c01 } from './common.js'

export const GB_DEF = {
  /** 盒子外沿：左右半宽、前沿 z、后沿 z、盒底 y、盒盖顶面 y */
  halfW: 11,
  front: 8.8,
  back: -27,
  bottom: -0.9,
  lid: 12.4,
  /** 板厚 */
  t: 0.6,
  /** 环形炮台比台面高多少（要和物理的 DL_PAN.ringH 一致） */
  ringH: 0.32
}

export function createGameBox(THREE, opts = {}) {
  const pan = opts.pan
  const R0 = pan.rb + pan.rw
  const top = pan.rw
  const cfg = { ...GB_DEF, ...(opts.box || {}) }
  const theme = { felt: '#1d4f37', wood: '#4a2a17', woodDark: '#24130a', lacquer: '#141110', velvet: '#0d0b0c', door: '#7d1312', doorInk: '#e9c46a', ...(opts.theme || {}) }
  const M = mats(THREE)
  const group = new THREE.Group()
  group.name = 'gamebox'
  const t = cfg.t
  const W = cfg.halfW * 2
  const Dz = cfg.front - cfg.back
  const zc = (cfg.front + cfg.back) / 2
  const addBox = (w, h, d, x, y, z, m, parent = group) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m)
    b.position.set(x, y, z)
    parent.add(b)
    return b
  }

  // ── 槽：平底绒布 + 弧形内壁（抛光深色木） ──
  const floor = new THREE.Mesh(new THREE.CircleGeometry(pan.rb + 0.02, 96), new THREE.MeshStandardMaterial({ map: feltTex(THREE, { base: theme.felt }), roughness: 0.95, metalness: 0 }))
  floor.rotation.x = -Math.PI / 2
  floor.position.y = 0.002
  group.add(floor)
  const wallPts = []
  for (let i = 0; i <= 32; i++) {
    const a = (i / 32) * (Math.PI / 2)
    wallPts.push(new THREE.Vector2(pan.rb + pan.rw * Math.sin(a), pan.rw - pan.rw * Math.cos(a)))
  }
  const wallTex = woodTex(THREE, { base: theme.wood, dark: theme.woodDark, seed: 7 })
  wallTex.wrapS = wallTex.wrapT = THREE.RepeatWrapping
  wallTex.repeat.set(4, 1)
  const wall = new THREE.Mesh(
    new THREE.LatheGeometry(wallPts, 128),
    new THREE.MeshPhysicalMaterial({ map: wallTex, roughness: 0.32, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.18, side: THREE.DoubleSide })
  )
  group.add(wall)
  const seam = new THREE.Mesh(new THREE.TorusGeometry(pan.rb + 0.02, 0.03, 8, 128), M.brass)
  seam.rotation.x = Math.PI / 2
  seam.position.y = 0.02
  group.add(seam)

  // ── 盒里台面（中间挖掉槽口），木纹 ──
  const inX = cfg.halfW - t
  const inF = cfg.front - t
  const inB = cfg.back + t
  const deckShape = new THREE.Shape()
  deckShape.moveTo(-inX, -inF)
  deckShape.lineTo(inX, -inF)
  deckShape.lineTo(inX, -inB)
  deckShape.lineTo(-inX, -inB)
  deckShape.closePath()
  const hole = new THREE.Path()
  hole.absarc(0, 0, R0, 0, TAU, true)
  deckShape.holes.push(hole)
  const deckTex = woodTex(THREE, { base: '#4e2d1a', dark: '#24120a', seed: 11 })
  deckTex.wrapS = deckTex.wrapT = THREE.RepeatWrapping
  deckTex.repeat.set(1 / 14, 1 / 14)
  const deck = new THREE.Mesh(new THREE.ShapeGeometry(deckShape, 96), new THREE.MeshPhysicalMaterial({ map: deckTex, roughness: 0.45, clearcoat: 0.5, clearcoatRoughness: 0.3 }))
  deck.rotation.x = -Math.PI / 2
  deck.position.y = top
  group.add(deck)

  // ── 盒身：外面黑漆，里面黑丝绒（不反光，盒里的东西更跳） ──
  const lac = new THREE.MeshPhysicalMaterial({ color: theme.lacquer, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.1 })
  const velvet = new THREE.MeshStandardMaterial({ color: theme.velvet, roughness: 1, metalness: 0 })
  // 一块板 = 外层漆 + 内层丝绒（内层稍微往里缩一点点，避免闪面）
  const H = cfg.lid - cfg.bottom
  const yc = (cfg.lid + cfg.bottom) / 2
  const panel = (w, h, d, x, y, z, inward) => {
    addBox(w, h, d, x, y, z, lac)
    const v = addBox(inward[0] ? 0.02 : w - 0.04, inward[1] ? 0.02 : h - 0.04, inward[2] ? 0.02 : d - 0.04, x + inward[0] * (d / 2 + 0.011), y + inward[1] * (h / 2 + 0.011), z + inward[2] * (d / 2 + 0.011), velvet)
    v.scale.set(1, 1, 1)
  }
  addBox(W, H, t, 0, yc, cfg.front - t / 2, lac)
  addBox(W - 0.04, H - 0.04, 0.02, 0, yc, cfg.front - t - 0.011, velvet)
  addBox(W, H, t, 0, yc, cfg.back + t / 2, lac)
  addBox(W - 0.04, H - 0.04, 0.02, 0, yc, cfg.back + t + 0.011, velvet)
  addBox(t, H, Dz, -cfg.halfW + t / 2, yc, zc, lac)
  addBox(0.02, H - 0.04, Dz - 0.04, -cfg.halfW + t + 0.011, yc, zc, velvet)
  addBox(t, H, Dz, cfg.halfW - t / 2, yc, zc, lac)
  addBox(0.02, H - 0.04, Dz - 0.04, cfg.halfW - t - 0.011, yc, zc, velvet)
  addBox(W, t, Dz, 0, cfg.bottom + t / 2, zc, lac)
  void panel

  // ── 盒盖：一块板，正中挖洞（洞比门小一圈，门的外沿压在盖板里） ──
  const lidT = 0.55
  // 洞口比槽小一圈：相机从高处往下钻，看得出是穿过一个圆洞
  const holeR = opts.holeR ?? 3.2
  const Rd = holeR + 0.45
  const lidShape = new THREE.Shape()
  lidShape.moveTo(-cfg.halfW, -cfg.front)
  lidShape.lineTo(cfg.halfW, -cfg.front)
  lidShape.lineTo(cfg.halfW, -cfg.back)
  lidShape.lineTo(-cfg.halfW, -cfg.back)
  lidShape.closePath()
  const lh = new THREE.Path()
  lh.absarc(0, 0, holeR, 0, TAU, true)
  lidShape.holes.push(lh)
  const lid = new THREE.Mesh(new THREE.ExtrudeGeometry(lidShape, { depth: lidT, bevelEnabled: false, curveSegments: 128 }), lac)
  lid.rotation.x = -Math.PI / 2
  lid.position.y = cfg.lid - lidT
  group.add(lid)
  // 盖板底面的丝绒
  const lidIn = new THREE.Mesh(new THREE.ShapeGeometry(lidShape, 128), velvet)
  lidIn.rotation.x = Math.PI / 2
  lidIn.scale.y = -1
  lidIn.position.y = cfg.lid - lidT - 0.01
  group.add(lidIn)
  // 洞口一圈铜边 + 盖板四周铜边
  const holeRim = new THREE.Mesh(new THREE.TorusGeometry(holeR, 0.11, 12, 160), M.brass)
  holeRim.rotation.x = Math.PI / 2
  holeRim.position.y = cfg.lid + 0.01
  group.add(holeRim)
  const outerRim = new THREE.Mesh(new THREE.TorusGeometry(holeR + 1.05, 0.05, 8, 160), M.brass)
  outerRim.rotation.x = Math.PI / 2
  outerRim.position.y = cfg.lid + 0.005
  group.add(outerRim)
  // 洞口一圈铜钉（像表盘刻度）
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * TAU
    const s = new THREE.Mesh(new THREE.CylinderGeometry(i % 3 ? 0.06 : 0.1, i % 3 ? 0.06 : 0.1, 0.04, 12), M.brass)
    s.position.set(Math.cos(a) * (holeR + 0.6), cfg.lid + 0.02, Math.sin(a) * (holeR + 0.6))
    group.add(s)
  }
  const edge = (w, d, x, z) => addBox(w, 0.14, d, x, cfg.lid + 0.02, z, M.brass)
  edge(W + 0.1, 0.14, 0, cfg.front)
  edge(W + 0.1, 0.14, 0, cfg.back)
  edge(0.14, Dz + 0.1, -cfg.halfW, zc)
  edge(0.14, Dz + 0.1, cfg.halfW, zc)
  // 竖向的铜包角
  for (const sx of [-1, 1]) for (const sz of [cfg.front, cfg.back]) addBox(0.5, H + 0.1, 0.5, sx * (cfg.halfW - 0.2), yc, sz - Math.sign(sz) * 0.2, M.darkBrass)
  // 盒脚
  for (const sx of [-1, 1]) for (const sz of [cfg.front - 1.4, cfg.back + 1.4]) {
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.75, 0.6, 24), M.darkBrass)
    foot.position.set(sx * (cfg.halfW - 1.4), cfg.bottom - 0.3, sz)
    group.add(foot)
  }
  // 正面铜铭牌
  const font = opts.font || FONTS.serif
  const title = String(opts.title || '骰子人生')
  const plateTex = canvasTex(THREE, 1024, 256, (g, w, h) => {
    const lg = g.createLinearGradient(0, 0, 0, h)
    lg.addColorStop(0, '#e2c172')
    lg.addColorStop(0.5, '#b88d3c')
    lg.addColorStop(1, '#8a6526')
    g.fillStyle = lg
    g.fillRect(0, 0, w, h)
    g.strokeStyle = '#5a3f12'
    g.lineWidth = 8
    g.strokeRect(14, 14, w - 28, h - 28)
    g.font = `900 150px ${font}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillStyle = '#3a2508'
    g.fillText(title, w / 2, h / 2 + 8)
  })
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.75), new THREE.MeshStandardMaterial({ map: plateTex, metalness: 0.9, roughness: 0.35 }))
  plate.position.set(0, (cfg.bottom + cfg.lid) / 2, cfg.front + 0.012)
  group.add(plate)

  // ── 环形炮台：凸起一圈，外沿和内沿各一道铜边 ──
  const ringIn = R0
  const ringOut = pan.ringOut
  const ringShape = new THREE.Shape()
  ringShape.absarc(0, 0, ringOut, 0, TAU, false)
  const rh = new THREE.Path()
  rh.absarc(0, 0, ringIn, 0, TAU, true)
  ringShape.holes.push(rh)
  const ringTex = woodTex(THREE, { base: '#3b2213', dark: '#1a0d06', seed: 23, rings: 60 })
  const ring = new THREE.Mesh(
    new THREE.ExtrudeGeometry(ringShape, { depth: cfg.ringH, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 3, curveSegments: 128 }),
    new THREE.MeshPhysicalMaterial({ map: ringTex, roughness: 0.38, clearcoat: 0.9, clearcoatRoughness: 0.15 })
  )
  ring.rotation.x = -Math.PI / 2
  ring.position.y = top
  group.add(ring)
  const ringTop = top + cfg.ringH + 0.06
  for (const [r, w] of [[ringIn + 0.05, 0.06], [ringOut - 0.02, 0.08]]) {
    const tr = new THREE.Mesh(new THREE.TorusGeometry(r, w, 10, 160), M.brass)
    tr.rotation.x = Math.PI / 2
    tr.position.y = ringTop
    group.add(tr)
  }
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 12), M.brass)
    s.position.set(Math.cos(a) * (ringOut - 0.4), ringTop + 0.01, Math.sin(a) * (ringOut - 0.4))
    group.add(s)
  }

  // ── 光圈门：9 片叶片，关着时拼成一个整圆盖在盒盖的洞上（字印在叶片上）；
  //    开门 = 每片绕销钉转进盖板夹层里，洞口从中心张开 —— 相机从洞里钻进去 ──
  const NB = 9
  // 叶片夹在盖板的上下两层之间（盖板顶面往下 0.18）：转出洞口的部分被盖板挡住
  const doorY = cfg.lid - 0.18
  const doorTex = canvasTex(THREE, 2048, 2048, (g, w, h) => {
    const cx = w / 2
    const cy = h / 2
    const rr = (w / 2) * (holeR / Rd)
    const rg = g.createRadialGradient(cx, cy * 0.92, rr * 0.1, cx, cy, rr)
    rg.addColorStop(0, '#a5221d')
    rg.addColorStop(0.75, theme.door)
    rg.addColorStop(1, '#420908')
    g.fillStyle = '#2a0605'
    g.fillRect(0, 0, w, h)
    g.fillStyle = rg
    g.beginPath()
    g.arc(cx, cy, w / 2, 0, TAU)
    g.fill()
    g.strokeStyle = theme.doorInk
    g.lineWidth = 9
    g.beginPath()
    g.arc(cx, cy, rr * 0.92, 0, TAU)
    g.stroke()
    g.lineWidth = 3
    g.beginPath()
    g.arc(cx, cy, rr * 0.86, 0, TAU)
    g.stroke()
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * TAU
      g.fillStyle = theme.doorInk
      g.beginPath()
      g.arc(cx + Math.cos(a) * rr * 0.89, cy + Math.sin(a) * rr * 0.89, i % 3 === 0 ? 10 : 5, 0, TAU)
      g.fill()
    }
    const chars = [...title]
    g.fillStyle = theme.doorInk
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.shadowColor = 'rgba(0,0,0,0.55)'
    g.shadowBlur = 18
    g.shadowOffsetY = 8
    if (chars.length === 4) {
      g.font = `900 ${Math.round(rr * 0.52)}px ${font}`
      chars.forEach((c, i) => g.fillText(c, cx + (i % 2 ? 1 : -1) * rr * 0.31, cy + (i < 2 ? -1 : 1) * rr * 0.31 + rr * 0.03))
    } else {
      const fs = Math.min(rr * 0.5, (rr * 1.5) / Math.max(1, chars.length))
      g.font = `900 ${Math.round(fs)}px ${font}`
      g.fillText(title, cx, cy + fs * 0.05)
    }
  })
  const doorMat = new THREE.MeshPhysicalMaterial({ map: doorTex, roughness: 0.3, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.1, side: THREE.DoubleSide })
  // 叶片：扇形（顶点在圆心、弧在 Rd 上，左右各多盖一点，关着时互相压住拼成整圆）。每片绕弧一端的销钉在盖板夹层里转，
  // 转开时整片收进盖板里面（洞口外面被盖板挡住），洞口从中间一点一点变大 —— 和相机的光圈一样
  const blades = []
  const half = (Math.PI / NB) * 1.25
  const PHI = 1.6
  for (let i = 0; i < NB; i++) {
    const a = (i / NB) * TAU
    const sh = new THREE.Shape()
    sh.moveTo(0, 0)
    for (let k = 0; k <= 24; k++) {
      const u = a - half + (half * 2 * k) / 24
      sh.lineTo(Math.cos(u) * Rd, Math.sin(u) * Rd)
    }
    sh.closePath()
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: false, curveSegments: 24 })
    // UV 按「关着时」的位置铺：整圆上的字跟着叶片走
    const pos = geo.attributes.position
    const uv = new Float32Array(pos.count * 2)
    for (let k = 0; k < pos.count; k++) {
      uv[k * 2] = 0.5 + pos.getX(k) / (2 * Rd)
      uv[k * 2 + 1] = 0.5 + pos.getY(k) / (2 * Rd)
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    // 销钉在弧的一端往里一点：把几何挪到以销钉为原点，转动就是绕销钉
    const px = Math.cos(a + half) * (Rd - 0.2)
    const py = Math.sin(a + half) * (Rd - 0.2)
    geo.translate(-px, -py, 0)
    const m = new THREE.Mesh(geo, doorMat)
    const pivot = new THREE.Group()
    pivot.position.set(px, py, 0)
    pivot.add(m)
    // 形状画在 xy 平面：转到水平（y → -z），叠在盖板夹层里，一片比一片低一点点（互相压着，不闪面）
    const holder = new THREE.Group()
    holder.rotation.x = -Math.PI / 2
    holder.position.y = doorY - i * 0.012
    holder.add(pivot)
    group.add(holder)
    blades.push({ holder, pivot, a })
  }
  /** open 0..1：每片绕自己的销钉转 PHI，开到底整片都收进盖板里（洞口全露出来） */
  const setIris = (open) => {
    const o = c01(open)
    const e = o * o * (3 - 2 * o)
    for (const b of blades) b.pivot.rotation.z = e * PHI
  }
  setIris(0)
  // 洞口下面一圈短短的铜衬筒（相机钻过洞口时，看得到洞壁从画面四周掠过去）
  const throatH = 0.9
  const throat = new THREE.Mesh(new THREE.CylinderGeometry(holeR, holeR, throatH, 128, 1, true), new THREE.MeshStandardMaterial({ color: '#6b4a1c', metalness: 0.9, roughness: 0.38, side: THREE.BackSide }))
  throat.position.y = cfg.lid - lidT - throatH / 2
  group.add(throat)
  const throatLip = new THREE.Mesh(new THREE.TorusGeometry(holeR - 0.02, 0.07, 10, 160), M.brass)
  throatLip.rotation.x = Math.PI / 2
  throatLip.position.y = cfg.lid - lidT - throatH
  group.add(throatLip)
  shadowAll(group, true, true)
  floor.castShadow = false
  deck.castShadow = false
  return { group, setIris, ringTop, top, R0, cfg, doorTex, blades, floor, wall, deck, lid, holeR, doorY }
}
