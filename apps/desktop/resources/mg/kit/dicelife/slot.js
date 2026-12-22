/**
 * 骰子人生 —— 老虎机：一只红漆机柜，正面一个窗口露出**一个**大转轮的三格；转轮每一格左边是点数、右边是对应的人生。
 * 右侧一根拉杆；窗口四周一圈灯泡（跑马灯）；顶上一块招牌。
 * 局部坐标：机柜底面中心是原点，正面朝 +z。
 *
 *   const s = createSlot(THREE, { rows: [{ pts: 3, label: '天选之子' }, …], title: '人生转轮' })
 *   s.setReel(pos)     // pos = 窗口中间那一格是第几行（小数 = 转到一半）
 *   s.setLever(p)      // 0 = 立着，1 = 拉到底
 *   s.setLights(t, mode, win)  // mode: 'idle' | 'spin' | 'win'；win 0..1 中奖那一格的高亮
 */
import { TAU, canvasTex, mats, shadowAll, FONTS, rrect, hash } from './common.js'

export function createSlot(THREE, opts = {}) {
  const rows = opts.rows && opts.rows.length ? opts.rows : [{ pts: 1, label: '人生' }]
  const K = rows.length
  const font = opts.font || FONTS.serif
  const sans = FONTS.sans
  const M = mats(THREE)
  const group = new THREE.Group()
  group.name = 'slot'

  // 尺寸：窗口露 3 格，每格高 rowH
  const rowH = opts.rowH ?? 0.62
  const reelR = Math.max(1.6, (K * rowH) / TAU)
  const reelW = 6.2
  const W = reelW + 1.4
  const D = reelR * 2 + 0.9
  const winH = rowH * 3.05
  const winY = reelR + 0.9
  const signH = (W - 0.6) / 4
  const H = winY + winH / 2 + 0.3 + signH + 0.35

  // ── 机柜：圆角盒（红漆）+ 黑色底座 + 镀铬包边 ──
  const red = M.lacquerRed
  const cab = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), red)
  cab.position.set(0, H / 2, 0)
  group.add(cab)
  const base = new THREE.Mesh(new THREE.BoxGeometry(W + 0.3, 0.5, D + 0.3), M.lacquerBlack)
  base.position.y = 0.25
  group.add(base)
  const topCap = new THREE.Mesh(new THREE.BoxGeometry(W + 0.2, 0.25, D + 0.2), M.chrome)
  topCap.position.y = H + 0.12
  group.add(topCap)
  for (const sx of [-1, 1]) {
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.12, H, 0.12), M.chrome)
    edge.position.set(sx * (W / 2 + 0.02), H / 2, D / 2 + 0.02)
    group.add(edge)
  }

  // ── 招牌 ──
  const title = String(opts.title || '人生转轮')
  const signTex = canvasTex(THREE, 1024, 256, (g, w, h) => {
    const lg = g.createLinearGradient(0, 0, 0, h)
    lg.addColorStop(0, '#2a0b07')
    lg.addColorStop(1, '#120403')
    g.fillStyle = lg
    g.fillRect(0, 0, w, h)
    g.strokeStyle = '#e9c46a'
    g.lineWidth = 8
    rrect(g, 10, 10, w - 20, h - 20, 26)
    g.stroke()
    g.font = `900 150px ${font}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillStyle = '#f6d27a'
    g.shadowColor = 'rgba(255,170,40,0.6)'
    g.shadowBlur = 20
    g.fillText(title, w / 2, h / 2 + 8)
  })
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.6, (W - 0.6) / 4), new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: 0xffffff, emissiveIntensity: 0.55, roughness: 0.4 }))
  sign.position.set(0, H - 0.3 - signH / 2, D / 2 + 0.011)
  group.add(sign)

  // ── 转轮（沿 x 轴的圆柱）：贴图一圈 K 格，每格左点数、右人生 ──
  const RH = 160
  const reelTex = canvasTex(THREE, 1280, RH * K, (g, w, h) => {
    for (let i = 0; i < K; i++) {
      // 第 i 行画在倒数第 i 格（贴图 v 往上 = 转轮上方，见下面的 UV）
      const y = (K - 1 - i) * RH
      g.fillStyle = i % 2 ? '#f7f1e3' : '#efe6d0'
      g.fillRect(0, y, w, RH)
      // 分隔线
      g.fillStyle = '#c9b892'
      g.fillRect(0, y, w, 3)
      g.fillStyle = '#b02a20'
      g.fillRect(300, y + 10, 4, RH - 20)
      // 左：点数（大数字 + 「点」）
      const r = rows[i]
      g.textBaseline = 'middle'
      g.textAlign = 'center'
      g.fillStyle = '#b3130f'
      g.font = `900 104px ${sans}`
      g.fillText(String(r.pts), 130, y + RH / 2 + 4)
      g.fillStyle = '#5a4a32'
      g.font = `900 40px ${font}`
      g.fillText('点', 250, y + RH / 2 + 16)
      // 右：人生（一行放不下就缩字）
      const lab = String(r.label || '')
      let fs = 76
      g.font = `900 ${fs}px ${font}`
      while (g.measureText(lab).width > 900 && fs > 30) {
        fs -= 4
        g.font = `900 ${fs}px ${font}`
      }
      g.fillStyle = '#1b130c'
      g.textAlign = 'left'
      g.fillText(lab, 340, y + RH / 2 + 4)
    }
  })
  reelTex.wrapT = THREE.RepeatWrapping
  const reelGeo = new THREE.CylinderGeometry(reelR, reelR, reelW, 128, 1, true)
  reelGeo.rotateZ(Math.PI / 2)
  // 自己写 UV：u 沿轴向（x 从左到右），v 沿圆周 —— φ = atan2(y, z)，正前方 φ = 0；第 i 行在 φ = i·(2π/K)（往上数）
  {
    const pos = reelGeo.attributes.position
    const uv = reelGeo.attributes.uv
    for (let k = 0; k < pos.count; k++) {
      // 圆柱原来的 u 就是 θ/2π，rotateZ 之后 θ 正好等于 φ（接缝两列 u = 0 / 1，配 RepeatWrapping 正好接上）
      const x = pos.getX(k)
      const u0 = uv.getX(k)
      uv.setXY(k, (x + reelW / 2) / reelW, 0.5 / K + u0)
    }
    uv.needsUpdate = true
  }
  const reelMat = new THREE.MeshStandardMaterial({ map: reelTex, roughness: 0.55, emissiveMap: reelTex, emissive: 0xffffff, emissiveIntensity: 0.18 })
  const reel = new THREE.Mesh(reelGeo, reelMat)
  const reelPivot = new THREE.Group()
  reelPivot.position.set(0, winY, D / 2 - reelR - 0.25)
  reelPivot.add(reel)
  group.add(reelPivot)
  // 转轮两端的铜盘
  for (const sx of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(reelR + 0.05, reelR + 0.05, 0.08, 64), M.darkBrass)
    cap.rotation.z = Math.PI / 2
    cap.position.x = sx * (reelW / 2 + 0.04)
    reelPivot.add(cap)
  }

  // ── 窗口：正面挖一个口（用一圈黑框 + 玻璃 + 中线红箭头） ──
  const frameMat = M.chrome
  const winW = reelW - 0.1
  const fz = D / 2 + 0.03
  const bar = (w, h, x, y) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.18), frameMat)
    b.position.set(x, y, fz)
    group.add(b)
  }
  bar(winW + 0.5, 0.25, 0, winY + winH / 2 + 0.12)
  bar(winW + 0.5, 0.25, 0, winY - winH / 2 - 0.12)
  bar(0.25, winH + 0.5, -winW / 2 - 0.12, winY)
  bar(0.25, winH + 0.5, winW / 2 + 0.12, winY)
  // 窗口里转轮前面那块机柜要「挖空」：用一块黑色内衬挡住转轮以外的部分 —— 直接把窗口区域的机柜正面换成透明：
  // 做法：机柜正面在窗口处画一块黑色深框（内衬），转轮比机柜正面更靠前一点点露出来
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(winW, winH), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.08, roughness: 0.02, clearcoat: 1, depthWrite: false }))
  glass.position.set(0, winY, fz + 0.06)
  group.add(glass)
  // 中线：两侧红色三角箭头 + 一条细金线
  const arrowGeo = new THREE.ConeGeometry(0.22, 0.45, 3)
  for (const sx of [-1, 1]) {
    const a = new THREE.Mesh(arrowGeo, new THREE.MeshStandardMaterial({ color: '#e0221a', emissive: '#ff2a1a', emissiveIntensity: 0.6, roughness: 0.4 }))
    a.rotation.z = (sx * Math.PI) / 2
    a.position.set(sx * (winW / 2 + 0.55), winY, fz + 0.12)
    group.add(a)
  }
  // 中奖高亮：中线那一格一圈金框（平时透明）
  const hiMat = new THREE.MeshBasicMaterial({ color: '#ffd76a', transparent: true, opacity: 0, depthWrite: false, toneMapped: false })
  const hiFrame = new THREE.Group()
  for (const [w, h, x, y] of [
    [winW, 0.07, 0, rowH / 2],
    [winW, 0.07, 0, -rowH / 2],
    [0.07, rowH, -winW / 2, 0],
    [0.07, rowH, winW / 2, 0]
  ]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), hiMat)
    m.position.set(x, y, 0)
    hiFrame.add(m)
  }
  hiFrame.position.set(0, winY, fz + 0.08)
  group.add(hiFrame)

  // 正面挖窗：机柜盒子正面会挡住转轮。把机柜拆成「窗口四周的四块」更干净 —— 这里用一张有洞的正面板盖在机柜前面，
  // 机柜本体往后缩到转轮后面。
  cab.scale.z = 0.5
  cab.position.z = -D / 4
  const faceShape = new THREE.Shape()
  faceShape.moveTo(-W / 2, 0)
  faceShape.lineTo(W / 2, 0)
  faceShape.lineTo(W / 2, H)
  faceShape.lineTo(-W / 2, H)
  faceShape.closePath()
  const holeP = new THREE.Path()
  holeP.moveTo(-winW / 2, winY - winH / 2)
  holeP.lineTo(-winW / 2, winY + winH / 2)
  holeP.lineTo(winW / 2, winY + winH / 2)
  holeP.lineTo(winW / 2, winY - winH / 2)
  holeP.closePath()
  faceShape.holes.push(holeP)
  const facePanel = new THREE.Mesh(new THREE.ExtrudeGeometry(faceShape, { depth: D / 2, bevelEnabled: false }), red)
  facePanel.position.z = 0
  group.add(facePanel)
  // 窗口里面的黑色内衬（转轮上下露出来的缝里看到的是黑的）
  const liner = new THREE.Mesh(new THREE.BoxGeometry(winW, winH, 0.05), M.black)
  liner.position.set(0, winY, D / 2 - reelR * 2 - 0.4)
  group.add(liner)
  sign.position.z = D / 2 + 0.011
  facePanel.position.z = 0

  // ── 灯泡：窗口四周一圈 ──
  const bulbs = []
  const bulbGeo = new THREE.SphereGeometry(0.11, 12, 8)
  const ring = []
  const nx = 14
  const ny = 5
  const bx = winW / 2 + 0.38
  const by = winH / 2 + 0.38
  for (let i = 0; i < nx; i++) ring.push([-bx + (2 * bx * i) / (nx - 1), by])
  for (let i = 1; i < ny; i++) ring.push([bx, by - (2 * by * i) / ny])
  for (let i = nx - 1; i >= 0; i--) ring.push([-bx + (2 * bx * i) / (nx - 1), -by])
  for (let i = 1; i < ny; i++) ring.push([-bx, -by + (2 * by * i) / ny])
  for (const [x, y] of ring) {
    const m = new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffcf5a', emissiveIntensity: 0.2, roughness: 0.3 })
    const b = new THREE.Mesh(bulbGeo, m)
    b.position.set(x, winY + y, D / 2 + 0.12)
    group.add(b)
    bulbs.push(m)
  }

  // ── 拉杆：右侧，绕 x 轴往前下拉 ──
  const lever = new THREE.Group()
  lever.position.set(W / 2 + 0.25, winY - 0.4, D / 2 - 1.2)
  const hubL = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.4, 24), M.chrome)
  hubL.rotation.z = Math.PI / 2
  lever.add(hubL)
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.6, 12), M.chrome)
  arm.position.set(0.22, 1.3, 0)
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.32, 24, 16), new THREE.MeshPhysicalMaterial({ color: '#c8161a', roughness: 0.2, clearcoat: 1 }))
  knob.position.set(0.22, 2.65, 0)
  const armG = new THREE.Group()
  armG.add(arm, knob)
  lever.add(armG)
  group.add(lever)

  /** pos 增大 = 格子往下走（真老虎机的转法）；pos = i 时第 i 行正对中线 */
  const setReel = (pos) => {
    reel.rotation.x = (pos / K) * TAU
  }
  const setLever = (p) => {
    armG.rotation.x = p * 1.05
  }
  const setLights = (t, mode = 'idle', win = 0) => {
    const n = bulbs.length
    for (let i = 0; i < n; i++) {
      let e
      if (mode === 'spin') e = (i + Math.floor(t * 14)) % 4 === 0 ? 2.6 : 0.25
      else if (mode === 'win') e = Math.floor(t * 6) % 2 === i % 2 ? 2.8 : 0.4
      else e = 0.5 + 0.5 * Math.sin(t * 2 + i * 0.6) + hash(i) * 0.2
      bulbs[i].emissiveIntensity = e
    }
    hiMat.opacity = win
  }
  setReel(0)
  setLever(0)
  setLights(0)
  shadowAll(group, true, true)
  glass.castShadow = false
  return { group, setReel, setLever, setLights, K, size: { W, H, D }, win: { y: winY, z: fz, w: winW, h: winH }, reelTex, reel }
}
