/**
 * 骰子人生 —— 老式前装炮：铜炮管（车削出来，带炮口箍、炮耳、尾钮）+ 木炮车 + 两个辐条木轮。
 * 局部坐标：炮车中心在原点，炮口朝 +z（导演把它转向槽中心）。
 *
 *   const c = createCannon(THREE, { len: 3.2 })
 *   c.group.position…; c.group.rotation.y = …
 *   c.setPitch(rad)        // 炮管仰角（负 = 朝下打）
 *   c.fire(k)              // k = 开火后多少秒（< 0 = 还没开）：后坐、轮子回滚、炮口火光和烟
 *   c.muzzleLocal          // 炮口在 group 里的位置（Vector3）
 */
import { TAU, c01, easeOut, smooth, hash, canvasTex, mats, shadowAll, woodTex } from './common.js'

export function createCannon(THREE, opts = {}) {
  const L = opts.len ?? 3.2
  const M = mats(THREE)
  const group = new THREE.Group()
  group.name = 'cannon'
  const body = new THREE.Group() // 后坐时整体往后
  group.add(body)
  const bronze = new THREE.MeshStandardMaterial({ color: opts.metal || '#9a6b36', metalness: 1, roughness: 0.34 })
  const woodMat = new THREE.MeshStandardMaterial({ map: woodTex(THREE, { base: '#5b3a22', dark: '#2a170b', seed: 31, w: 512, h: 256, rings: 24 }), roughness: 0.7 })
  const ironMat = M.iron

  // ── 炮管：沿 +z。轮廓 [半径, 位置]：尾钮 → 炮尾 → 渐细 → 炮口箍 ──
  // 炮管最粗处半径 R = 0.2 L，炮膛半径 0.62 R（骰子要能从里面打出来；和 diceLifePhysics.ts 的 DL_CANNON 一致）
  const R = L * 0.2
  const BORE = 0.62
  const prof = [
    [0.0, -0.34],
    [0.16, -0.33],
    [0.19, -0.29],
    [0.11, -0.26],
    [0.13, -0.23],
    [0.88, -0.21],
    [1.0, -0.18],
    [1.0, -0.12],
    [0.93, -0.1],
    [0.93, 0.06],
    [0.99, 0.08],
    [0.99, 0.12],
    [0.9, 0.14],
    [0.82, 0.62],
    [0.88, 0.64],
    [0.88, 0.67],
    [0.82, 0.69],
    [0.8, 0.88],
    [0.88, 0.9],
    [0.96, 0.94],
    [0.96, 0.98],
    [0.9, 1.0],
    [BORE, 1.0],
    [BORE, 0.6]
  ]
  const pts = prof.map(([r, z]) => new THREE.Vector2(r * R, z * L))
  const barrelGeo = new THREE.LatheGeometry(pts, 48)
  // Lathe 沿 y 轴，转到沿 z
  barrelGeo.rotateX(Math.PI / 2)
  const barrel = new THREE.Mesh(barrelGeo, bronze)
  const pitch = new THREE.Group() // 绕炮耳（x 轴）转仰角
  pitch.position.set(0, R * 1.35, 0)
  pitch.add(barrel)
  body.add(pitch)
  // 炮膛里面黑的
  const bore = new THREE.Mesh(new THREE.CircleGeometry(BORE * R, 32), new THREE.MeshBasicMaterial({ color: 0x050403 }))
  bore.position.z = L * 0.6 + 0.01
  pitch.add(bore)
  // 炮耳
  const trun = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.16, R * 0.16, R * 2.3, 20), bronze)
  trun.rotation.z = Math.PI / 2
  pitch.add(trun)

  // ── 炮车：两块侧板 + 横梁 + 拖尾 ──
  const cheek = new THREE.Shape()
  const ch = R * 1.3
  cheek.moveTo(-L * 0.48, 0)
  cheek.lineTo(L * 0.22, 0)
  cheek.lineTo(L * 0.22, ch * 0.9)
  cheek.lineTo(L * 0.05, ch * 1.12)
  cheek.lineTo(-L * 0.2, ch * 0.75)
  cheek.lineTo(-L * 0.48, ch * 0.3)
  cheek.closePath()
  const cheekGeo = new THREE.ExtrudeGeometry(cheek, { depth: R * 0.22, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1 })
  // Shape 在 xy：x 当作前后（z），y 当作高
  cheekGeo.rotateY(-Math.PI / 2)
  for (const sx of [-1, 1]) {
    const c = new THREE.Mesh(cheekGeo, woodMat)
    c.position.set(sx * R * 1.04 + (sx > 0 ? R * 0.22 : 0), R * 0.12, 0)
    body.add(c)
  }
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.12, R * 0.12, R * 3.3, 16), ironMat)
  axle.rotation.z = Math.PI / 2
  axle.position.set(0, R * 0.62, L * 0.02)
  body.add(axle)
  const trail = new THREE.Mesh(new THREE.BoxGeometry(R * 1.6, R * 0.28, L * 0.36), woodMat)
  trail.position.set(0, R * 0.32, -L * 0.3)
  trail.rotation.x = -0.18
  body.add(trail)

  // ── 两个辐条轮 ──
  const wheelR = R * 1.05
  const makeWheel = () => {
    const w = new THREE.Group()
    const rim = new THREE.Mesh(new THREE.TorusGeometry(wheelR, R * 0.1, 10, 40), woodMat)
    rim.rotation.y = Math.PI / 2
    w.add(rim)
    const tire = new THREE.Mesh(new THREE.TorusGeometry(wheelR + R * 0.06, R * 0.05, 8, 48), ironMat)
    tire.rotation.y = Math.PI / 2
    w.add(tire)
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.2, R * 0.24, R * 0.34, 16), woodMat)
    hub.rotation.z = Math.PI / 2
    w.add(hub)
    for (let i = 0; i < 12; i++) {
      const sp = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.04, R * 0.055, wheelR * 0.92, 6), woodMat)
      const a = (i / 12) * TAU
      sp.position.set(0, Math.cos(a) * wheelR * 0.5, Math.sin(a) * wheelR * 0.5)
      sp.rotation.x = a
      w.add(sp)
    }
    return w
  }
  const wheels = [-1, 1].map((sx) => {
    const w = makeWheel()
    w.position.set(sx * R * 1.5, wheelR + R * 0.06 + 0.035, L * 0.02)
    body.add(w)
    return w
  })

  // ── 炮口火光（一张面向相机的贴图）+ 烟（几团贴图球） ──
  const flashTex = canvasTex(THREE, 256, 256, (g, w, h) => {
    const rg = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2)
    rg.addColorStop(0, 'rgba(255,250,220,1)')
    rg.addColorStop(0.25, 'rgba(255,190,80,0.95)')
    rg.addColorStop(0.6, 'rgba(255,90,20,0.45)')
    rg.addColorStop(1, 'rgba(255,60,0,0)')
    g.fillStyle = rg
    g.fillRect(0, 0, w, h)
    // 几道放射状火舌
    g.globalCompositeOperation = 'lighter'
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + hash(i) * 0.4
      g.strokeStyle = 'rgba(255,200,120,0.35)'
      g.lineWidth = 10
      g.beginPath()
      g.moveTo(w / 2, h / 2)
      g.lineTo(w / 2 + Math.cos(a) * w * 0.45, h / 2 + Math.sin(a) * h * 0.45)
      g.stroke()
    }
  })
  const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }))
  flash.visible = false
  const muzzle = new THREE.Object3D()
  muzzle.position.z = L * 1.02
  pitch.add(muzzle)
  muzzle.add(flash)
  const smokeTex = canvasTex(THREE, 256, 256, (g, w, h) => {
    for (let i = 0; i < 14; i++) {
      const x = w * (0.3 + hash(i * 3.1) * 0.4)
      const y = h * (0.3 + hash(i * 5.3) * 0.4)
      const r = w * (0.12 + hash(i * 7.7) * 0.16)
      const rg = g.createRadialGradient(x, y, 0, x, y, r)
      rg.addColorStop(0, 'rgba(235,232,226,0.5)')
      rg.addColorStop(1, 'rgba(235,232,226,0)')
      g.fillStyle = rg
      g.fillRect(0, 0, w, h)
    }
  })
  const puffs = []
  for (let i = 0; i < 9; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, color: 0xd8d4cc }))
    s.visible = false
    group.add(s)
    puffs.push({ s, dir: new THREE.Vector3(hash(i * 1.7) - 0.5, hash(i * 2.9) * 0.6 + 0.2, hash(i * 4.1) * 0.8 + 0.6), sp: 0.6 + hash(i * 6.3) * 0.9, sz: 0.6 + hash(i * 8.1) * 0.7 })
  }

  const setPitch = (a) => {
    pitch.rotation.x = -a
  }
  const mw = new THREE.Vector3()
  const md = new THREE.Vector3()
  const tmpQ = new THREE.Quaternion()
  /** k = 开火后多少秒（< 0 没开） */
  const fire = (k) => {
    const on = k >= 0
    // 后坐：0.06 秒猛退，然后 0.9 秒慢慢回位；轮子跟着滚
    const back = on ? (k < 0.06 ? easeOut(k / 0.06, 2) : 1 - smooth((k - 0.25) / 0.9)) : 0
    const d = back * L * 0.16
    body.position.z = -d
    for (const w of wheels) w.rotation.x = -d / wheelR
    // 炮管抖一下
    pitch.position.y = R * 1.35 + (on && k < 0.2 ? Math.sin(k * 90) * 0.02 * (1 - k / 0.2) : 0)
    // 火光：0.12 秒
    const fl = on ? 1 - c01(k / 0.09) : 0
    flash.visible = fl > 0.01
    flash.scale.setScalar(L * (0.32 + (1 - fl) * 0.38))
    flash.material.opacity = fl
    flash.position.z = L * 0.12
    // 烟：从炮口喷出、往前上方散开、变大变淡（3 秒）
    group.updateMatrixWorld(true)
    muzzle.getWorldPosition(mw)
    group.worldToLocal(mw)
    md.set(0, 0, 1).applyQuaternion(pitch.getWorldQuaternion(tmpQ)).applyQuaternion(group.getWorldQuaternion(new THREE.Quaternion()).invert())
    for (const p of puffs) {
      const a = k - 0.02
      const vis = on && a > 0 && a < 3
      p.s.visible = vis
      if (!vis) continue
      const u = easeOut(a / 3, 2.5)
      // 烟晚一拍才浓起来、先从炮口前一点冒：骰子出膛那几帧不被烟挡住
      p.s.position.copy(mw).addScaledVector(md, L * 0.25 + u * L * p.sp * 1.4).add(new THREE.Vector3(p.dir.x * u * L * 0.35, p.dir.y * u * L * 0.4 + a * 0.22, p.dir.z * u * L * 0.2))
      p.s.scale.setScalar(L * p.sz * (0.08 + u * 0.5))
      p.s.material.opacity = 0.5 * (1 - c01(a / 2.6)) * c01((a - 0.08) / 0.25)
    }
  }
  fire(-1)
  // 炮座：一块木台（铜包边），炮车踩在它上面（和 diceLifePhysics.ts 的 DL_CANNON.plinth* 一致，物理里也是一个碰撞体）
  if (opts.plinth) {
    const { h, w, d, back } = opts.plinth
    const pm = new THREE.MeshStandardMaterial({ map: woodTex(THREE, { base: '#3e2414', dark: '#1b0e06', seed: 37, w: 512, h: 256, rings: 30 }), roughness: 0.55 })
    const pb = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), pm)
    pb.position.set(0, -h / 2, -back)
    group.add(pb)
    for (const [ew, ed, ex, ez] of [
      [w + 0.04, 0.06, 0, -back + d / 2],
      [w + 0.04, 0.06, 0, -back - d / 2],
      [0.06, d + 0.04, w / 2, -back],
      [0.06, d + 0.04, -w / 2, -back]
    ]) {
      const e = new THREE.Mesh(new THREE.BoxGeometry(ew, 0.07, ed), M.darkBrass)
      e.position.set(ex, -0.03, ez)
      group.add(e)
    }
  }
  shadowAll(group, true, true)
  flash.castShadow = false
  for (const p of puffs) p.s.castShadow = false
  /** 炮口在 group 局部坐标里的位置 */
  const muzzleLocal = () => {
    group.updateMatrixWorld(true)
    const v = new THREE.Vector3()
    muzzle.getWorldPosition(v)
    return group.worldToLocal(v)
  }
  return { group, setPitch, fire, muzzleLocal, len: L, R }
}
