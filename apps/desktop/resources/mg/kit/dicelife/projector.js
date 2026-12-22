/**
 * 骰子人生 —— 老式胶片机（看片机样式）：中间一台机身，正面一块带遮光罩的观片窗（一次只显示一格画面），
 * 左右两条臂各挂一个片盘，胶片从左片盘出来、穿过机身的片门、绕到右片盘；机身前面一个镜头、侧面一个摇柄。
 * 局部坐标：底面中心是原点，观片窗朝 +z。
 *
 *   const p = createProjector(THREE, {})
 *   p.setTime(t, run)       // run 0..1：片盘转速 / 胶片走动；画面闪烁也按 t 走
 *   p.screen.uniforms…      // 观片窗是 crt.js 的材质（film 模式）：map 换图、on 开灯
 */
import { TAU, canvasTex, mats, shadowAll, hash } from './common.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { createCrtMaterial } from './crt.js'

export function createProjector(THREE, opts = {}) {
  const M = mats(THREE)
  const group = new THREE.Group()
  group.name = 'projector'
  const body = new THREE.MeshStandardMaterial({ color: opts.color || '#3c3f44', metalness: 0.55, roughness: 0.42 })
  const dark = M.black

  // ── 机身 + 底座 ──
  const BW = 4.4
  const BH = 3.6
  const BD = 3.2
  const baseY = opts.riser ?? 0
  if (baseY > 0) {
    const riser = new THREE.Mesh(new THREE.BoxGeometry(BW + 1.2, baseY, BD + 1.2), M.lacquerBlack)
    riser.position.y = baseY / 2
    group.add(riser)
  }
  const box = new THREE.Mesh(new RoundedBoxGeometry(BW, BH, BD, 4, 0.25), body)
  box.position.y = baseY + BH / 2 + 0.3
  group.add(box)
  const foot = new THREE.Mesh(new THREE.BoxGeometry(BW + 0.4, 0.3, BD + 0.4), dark)
  foot.position.y = baseY + 0.15
  group.add(foot)

  // ── 观片窗：遮光罩 + 屏（4:3） ──
  const SW = 3.2
  const SH = 2.4
  const scr = createCrtMaterial(THREE, { aspect: SW / SH, film: true, curve: 0.03, lines: 0, on: 0, bright: 1.15 })
  scr.uniforms.lines.value = 1e-6
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), scr.mat)
  const sy = baseY + 0.3 + BH * 0.58
  screen.position.set(0, sy, BD / 2 + 0.06)
  group.add(screen)
  const hood = new THREE.Group()
  const hm = M.black
  const hw = SW + 0.3
  const hh = SH + 0.3
  const hd = 0.9
  for (const [w, h, x, y] of [
    [hw, 0.12, 0, hh / 2],
    [hw, 0.12, 0, -hh / 2],
    [0.12, hh, -hw / 2, 0],
    [0.12, hh, hw / 2, 0]
  ]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, hd), hm)
    b.position.set(x, y, hd / 2)
    hood.add(b)
  }
  hood.position.set(0, sy, BD / 2)
  group.add(hood)

  // ── 镜头（机身前下方）+ 摇柄 ──
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.6, 32), M.chrome)
  lens.rotation.x = Math.PI / 2
  lens.position.set(BW * 0.34, baseY + 0.3 + BH * 0.1, BD / 2 + 0.3)
  group.add(lens)
  const glassL = new THREE.Mesh(new THREE.CircleGeometry(0.27, 32), new THREE.MeshPhysicalMaterial({ color: '#0d1116', metalness: 0, roughness: 0.05, clearcoat: 1 }))
  glassL.position.set(lens.position.x, lens.position.y, BD / 2 + 0.61)
  group.add(glassL)
  const crank = new THREE.Group()
  const crArm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.1, 0.12), M.chrome)
  crArm.position.y = 0.5
  const crKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.5, 12), dark)
  crKnob.rotation.z = Math.PI / 2
  crKnob.position.set(0.3, 1.0, 0)
  crank.add(crArm, crKnob)
  crank.position.set(BW / 2 + 0.1, baseY + 0.3 + BH * 0.5, 0)
  group.add(crank)

  // ── 两个片盘：挂在左右臂上，盘面朝前 ──
  const reelR = opts.reelR ?? 1.6
  const reelTex = canvasTex(THREE, 512, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h)
    g.fillStyle = '#c9ccd1'
    g.beginPath()
    g.arc(w / 2, h / 2, w / 2 - 2, 0, TAU)
    g.fill()
    // 镂空的三个大孔
    g.globalCompositeOperation = 'destination-out'
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU
      g.beginPath()
      g.ellipse(w / 2 + Math.cos(a) * w * 0.27, h / 2 + Math.sin(a) * h * 0.27, w * 0.15, h * 0.12, a, 0, TAU)
      g.fill()
    }
    g.globalCompositeOperation = 'source-over'
    g.fillStyle = '#7d828a'
    g.beginPath()
    g.arc(w / 2, h / 2, w * 0.07, 0, TAU)
    g.fill()
  })
  // 镂空用 alphaToCoverage（画面是 4 倍 MSAA）：alphaTest 的硬边在片盘转起来时一圈锯齿一闪一闪
  const reelMat = new THREE.MeshStandardMaterial({ map: reelTex, metalness: 0.8, roughness: 0.35, alphaToCoverage: true, side: THREE.DoubleSide })
  const filmMat = new THREE.MeshStandardMaterial({ color: '#2a1d12', roughness: 0.4, metalness: 0.1 })
  const reels = []
  // 片盘挂在机身两侧、和观片窗差不多高（盒子里高度有限）
  const armY = baseY + 0.3 + BH * 0.62
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.22, 0.22), M.chrome)
    arm.position.set(sx * (BW / 2 + 0.9), armY, -0.3)
    group.add(arm)
    const r = new THREE.Group()
    r.position.set(sx * (BW / 2 + reelR + 0.35), armY, -0.3)
    // 两片盘面 + 中间一卷胶片（左边那卷粗、右边那卷细，看着在放）
    for (const dz of [-0.22, 0.22]) {
      const disk = new THREE.Mesh(new THREE.CircleGeometry(reelR, 48), reelMat)
      disk.position.z = dz
      r.add(disk)
    }
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(sx < 0 ? reelR * 0.82 : reelR * 0.5, sx < 0 ? reelR * 0.82 : reelR * 0.5, 0.4, 48), filmMat)
    roll.rotation.x = Math.PI / 2
    r.add(roll)
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.7, 16), M.chrome)
    hub.rotation.x = Math.PI / 2
    r.add(hub)
    group.add(r)
    reels.push(r)
  }
  // 胶片：片盘下沿 → 机身顶的导轮 → 另一边；一条带齿孔的贴图，走片时贴图滚动
  const stripTex = canvasTex(
    THREE,
    64,
    512,
    (g, w, h) => {
      g.fillStyle = '#2b1e14'
      g.fillRect(0, 0, w, h)
      g.fillStyle = '#d8cdb8'
      for (let y = 6; y < h; y += 22) {
        g.fillRect(4, y, 8, 12)
        g.fillRect(w - 12, y, 8, 12)
      }
      g.fillStyle = 'rgba(255,220,170,0.25)'
      for (let y = 0; y < h; y += 96) g.fillRect(16, y + 4, w - 32, 86)
    },
    { repeat: [1, 6] }
  )
  stripTex.wrapT = THREE.RepeatWrapping
  const stripMat = new THREE.MeshStandardMaterial({ map: stripTex, roughness: 0.4, side: THREE.DoubleSide })
  // 胶片：左片盘顶 → 机身顶的左导轮 → 右导轮 → 右片盘顶
  const rx = BW / 2 + reelR + 0.35
  const topY = baseY + 0.3 + BH + 0.15
  const pathPts = [
    new THREE.Vector3(-rx, armY + reelR * 0.8, -0.3),
    new THREE.Vector3(-rx * 0.62, topY + 0.25, -0.3),
    new THREE.Vector3(-BW / 2 + 0.3, topY, -0.3),
    new THREE.Vector3(0, topY - 0.08, -0.3),
    new THREE.Vector3(BW / 2 - 0.3, topY, -0.3),
    new THREE.Vector3(rx * 0.62, topY + 0.2, -0.3),
    new THREE.Vector3(rx, armY + reelR * 0.5, -0.3)
  ]
  const curve = new THREE.CatmullRomCurve3(pathPts)
  // 扁带：沿曲线扫一条宽 0.34 的带（法线朝前）
  const segs = 60
  const sv = []
  const su = []
  const si = []
  for (let i = 0; i <= segs; i++) {
    const p = curve.getPoint(i / segs)
    sv.push(p.x, p.y, p.z - 0.17, p.x, p.y, p.z + 0.17)
    su.push(0, i / segs, 1, i / segs)
    if (i < segs) si.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
  }
  const stripGeo = new THREE.BufferGeometry()
  stripGeo.setAttribute('position', new THREE.Float32BufferAttribute(sv, 3))
  stripGeo.setAttribute('uv', new THREE.Float32BufferAttribute(su, 2))
  stripGeo.setIndex(si)
  stripGeo.computeVertexNormals()
  const strip = new THREE.Mesh(stripGeo, stripMat)
  group.add(strip)
  // 机身顶上的两个导轮
  for (const sx of [-1, 1]) {
    const rl = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.5, 20), M.chrome)
    rl.rotation.x = Math.PI / 2
    rl.position.set(sx * (BW / 2 - 0.3), topY, -0.3)
    group.add(rl)
  }
  // 指示灯
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), new THREE.MeshStandardMaterial({ color: '#ff5a2a', emissive: '#ff3a10', emissiveIntensity: 0 }))
  led.position.set(-BW * 0.36, baseY + 0.3 + BH * 0.16, BD / 2 + 0.02)
  group.add(led)

  let acc = 0
  let lastT = 0
  /** run：0 停、1 正常放映（片盘转、胶片走） */
  const setTime = (t, run = 0) => {
    // 转角按时间积分（run 变化时不跳）：这里用解析式近似 —— 调用方保证 run 是分段平滑的
    acc += (t - lastT) * run
    lastT = t
    reels[0].rotation.z = -acc * 2.2
    reels[1].rotation.z = -acc * 3.4
    crank.rotation.x = acc * 4
    stripTex.offset.y = -acc * 0.6
    led.material.emissiveIntensity = run > 0.05 ? 2.5 : 0.2
    scr.uniforms.time.value = t
  }
  /** 直接给转过的量（导演自己积分时用） */
  const setRun = (a, t) => {
    acc = a
    lastT = t
    setTime(t, 0)
    led.material.emissiveIntensity = 2.5
  }
  shadowAll(group, true, true)
  screen.castShadow = false
  void hash
  return { group, setTime, setRun, screen: scr, screenMesh: screen, size: { BW, BH, BD, SW, SH, sy, armY, reelR } }
}
