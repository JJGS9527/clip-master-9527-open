/**
 * 骰子人生 —— 老式方块电脑（米色一体机，显像管屏幕）：圆角方盒、正面一圈斜面边框、
 * 中间凸一点点的 4:3 屏幕（crt.js 的着色器）、屏幕下面软驱口、彩色小标牌、电源灯；侧面散热格栅。
 * 局部坐标：底面中心是原点，屏幕朝 +z。
 *
 *   const pc = createComputer(THREE, {})
 *   pc.screen.uniforms.map.value = 某张图；pc.screen.uniforms.on.value = 开机进度
 *   pc.setLed(on)
 */
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { canvasTex, mats, shadowAll, rrShape } from './common.js'
import { createCrtMaterial } from './crt.js'

export function createComputer(THREE, opts = {}) {
  const M = mats(THREE)
  const group = new THREE.Group()
  group.name = 'computer'
  const W = opts.w ?? 18
  const H = opts.h ?? 15
  const D = opts.d ?? 16
  const beige = new THREE.MeshPhysicalMaterial({ color: opts.color || '#d8cdb1', roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.5 })
  const beigeDark = new THREE.MeshStandardMaterial({ color: '#b3a88c', roughness: 0.62 })

  // ── 机身：主体 + 后面收窄的显像管仓 ──
  const body = new THREE.Mesh(new RoundedBoxGeometry(W, H, D * 0.62, 6, 0.9), beige)
  body.position.set(0, H / 2 + 0.4, D * 0.19)
  group.add(body)
  const back = new THREE.Mesh(new RoundedBoxGeometry(W * 0.8, H * 0.82, D * 0.5, 6, 1.2), beige)
  back.position.set(0, H * 0.46 + 0.4, -D * 0.22)
  group.add(back)
  const foot = new THREE.Mesh(new RoundedBoxGeometry(W * 0.9, 0.6, D * 0.85, 3, 0.25), beigeDark)
  foot.position.set(0, 0.3, 0)
  group.add(foot)

  // ── 正面：屏幕区（深一点的斜面框）+ 屏幕 ──
  const fz = D * 0.19 + D * 0.31
  const SW = W * 0.66
  const SH = SW * 0.75
  const sy = H * 0.6 + 0.4
  // 斜面框：一块中间挖了圆角方洞的板（洞比屏幕小一圈，压住屏幕的四边）。屏幕的边从洞壁里穿出来，两个面是垂直相交的，不会抢深度
  const bzShape = rrShape(THREE, SW + 1.6, SH + 1.6, 0.6)
  const bzHole = rrShape(THREE, SW - 0.24, SH - 0.24, 0.55)
  bzShape.holes.push(new THREE.Path(bzHole.getPoints(12).reverse()))
  const BZ_D = 0.42
  const bezel = new THREE.Mesh(new THREE.ExtrudeGeometry(bzShape, { depth: BZ_D, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 2, curveSegments: 12 }), beigeDark)
  // 前脸在 fz + 0.64：屏幕四边在 fz + 0.12、中心凸到 fz + 0.57，整块玻璃都缩在框里（框的前脸要在凸面最高处之前，
  // 不然玻璃在四条边的中段从框里鼓出来，交线是一条波浪线，镜头一动就抖）
  bezel.position.set(0, sy, fz + 0.64 - BZ_D - 0.06)
  group.add(bezel)
  // 屏幕后面的黑框：前脸要在屏幕四边（屏幕凸面最低处 fz + 0.12）后面 —— 以前前脸在 fz + 0.22，弧形屏幕的四个角和它的前脸斜着相交，
  // 两个面抢深度，四个角一闪一闪地「抖」
  const inner = new THREE.Mesh(new RoundedBoxGeometry(SW + 0.4, SH + 0.4, 0.4, 4, 0.18), new THREE.MeshStandardMaterial({ color: '#1b1b1a', roughness: 0.7 }))
  inner.position.set(0, sy, fz - 0.14)
  group.add(inner)
  const scr = createCrtMaterial(THREE, { aspect: SW / SH, curve: 0.1, lines: 240, on: 0, bright: 1.05 })
  // 屏幕：中间往外凸一点（显像管玻璃）
  const sgeo = new THREE.PlaneGeometry(SW, SH, 24, 18)
  const sp = sgeo.attributes.position
  for (let i = 0; i < sp.count; i++) {
    const x = sp.getX(i) / (SW / 2)
    const y = sp.getY(i) / (SH / 2)
    sp.setZ(i, 0.45 * (1 - x * x * 0.5 - y * y * 0.5))
  }
  sgeo.computeVertexNormals()
  const screen = new THREE.Mesh(sgeo, scr.mat)
  screen.position.set(0, sy, fz + 0.12)
  group.add(screen)
  // 屏幕玻璃的反光层（很淡，只反出环境里的灯箱）
  const glass = new THREE.Mesh(sgeo, new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: 0.06, roughness: 0.05, metalness: 0, clearcoat: 1, depthWrite: false }))
  glass.position.copy(screen.position)
  glass.position.z += 0.02
  group.add(glass)

  // ── 屏幕下面：软驱口、标牌、电源灯、几道装饰槽 ──
  const by = sy - SH / 2 - 1.55
  const slot = new THREE.Mesh(new THREE.BoxGeometry(W * 0.3, 0.22, 0.2), M.black)
  slot.position.set(W * 0.2, by, fz + 0.02)
  group.add(slot)
  const slotFrame = new THREE.Mesh(new THREE.BoxGeometry(W * 0.34, 0.7, 0.1), beigeDark)
  slotFrame.position.set(W * 0.2, by, fz - 0.01)
  group.add(slotFrame)
  const badgeTex = canvasTex(THREE, 256, 256, (g, w, h) => {
    const cols = ['#5cb85c', '#f0c419', '#f08a24', '#e0302a', '#8e44ad', '#2d8fd5']
    g.fillStyle = '#f3efe4'
    g.fillRect(0, 0, w, h)
    cols.forEach((c, i) => {
      g.fillStyle = c
      g.fillRect(40, 40 + i * 30, w - 80, 30)
    })
  })
  const badge = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshStandardMaterial({ map: badgeTex, roughness: 0.4 }))
  badge.position.set(-W * 0.3, by, fz + 0.02)
  group.add(badge)
  const ledMat = new THREE.MeshStandardMaterial({ color: '#3a3', emissive: '#4f4', emissiveIntensity: 0 })
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.12, 0.08), ledMat)
  led.position.set(-W * 0.15, by, fz + 0.03)
  group.add(led)
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, 0.05, 0.05), beigeDark)
    g.position.set(0, 1.3 + i * 0.35, fz - 0.02)
    group.add(g)
  }
  // 侧面格栅
  for (const sx of [-1, 1])
    for (let i = 0; i < 9; i++) {
      const v = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, D * 0.32), beigeDark)
      v.position.set(sx * (W / 2 + 0.01), H * 0.35 + i * 0.6, D * 0.1)
      group.add(v)
    }

  const setLed = (on) => {
    ledMat.emissiveIntensity = on ? 2.2 : 0
  }
  shadowAll(group, true, true)
  screen.castShadow = false
  glass.castShadow = false
  glass.receiveShadow = false
  return { group, screen: scr, screenMesh: screen, setLed, size: { W, H, D, SW, SH, sy, fz: fz + 0.12 } }
}
