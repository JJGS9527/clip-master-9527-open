/**
 * 骰子人生 —— 相片打印机 + 打出来的照片。
 *   createPrinter：一台小方盒子（浅灰），正面下方一条出纸口，顶上一块小屏和两个按钮。照片从出纸口往前（+z）吐出来。
 *   createPrint：一张照片（白边 + 图），可以弯一点点（掉落时像纸一样飘）。
 * 局部坐标：打印机底面中心是原点，出纸口朝 +z。
 */
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mats, shadowAll } from './common.js'

export function createPrinter(THREE, opts = {}) {
  const M = mats(THREE)
  const group = new THREE.Group()
  group.name = 'printer'
  const W = opts.w ?? 8.4
  const H = opts.h ?? 3.4
  const D = opts.d ?? 6.4
  const shell = new THREE.MeshPhysicalMaterial({ color: opts.color || '#d9d9d4', roughness: 0.42, clearcoat: 0.4, clearcoatRoughness: 0.3 })
  const body = new THREE.Mesh(new RoundedBoxGeometry(W, H, D, 5, 0.6), shell)
  body.position.y = H / 2
  group.add(body)
  // 顶面一块斜着的小控制面板
  const panel = new THREE.Mesh(new RoundedBoxGeometry(W * 0.5, 0.3, D * 0.3, 3, 0.12), M.plasticDark)
  panel.position.set(-W * 0.12, H + 0.05, D * 0.18)
  group.add(panel)
  const lcdMat = new THREE.MeshStandardMaterial({ color: '#2a4a5a', emissive: '#4ad0ff', emissiveIntensity: 0.25, roughness: 0.3 })
  const lcd = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.26, D * 0.2), lcdMat)
  lcd.rotation.x = -Math.PI / 2
  lcd.position.set(-W * 0.2, H + 0.21, D * 0.18)
  group.add(lcd)
  for (let i = 0; i < 2; i++) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.14, 16), i ? M.plasticGray : new THREE.MeshStandardMaterial({ color: '#d0302a', roughness: 0.4 }))
    b.position.set(W * 0.05 + i * 0.6, H + 0.24, D * 0.18)
    group.add(b)
  }
  // 出纸口：正面靠下的一条黑缝 + 一块托板
  const mouthY = H * 0.32
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(W * 0.78, 0.18, 0.2), M.black)
  mouth.position.set(0, mouthY, D / 2 + 0.01)
  group.add(mouth)
  const lip = new THREE.Mesh(new THREE.BoxGeometry(W * 0.82, 0.08, 0.9), shell)
  lip.position.set(0, mouthY - 0.18, D / 2 + 0.4)
  group.add(lip)
  const ledMat = new THREE.MeshStandardMaterial({ color: '#3a3', emissive: '#3f6', emissiveIntensity: 0.4 })
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), ledMat)
  led.position.set(W * 0.38, H * 0.7, D / 2 + 0.02)
  group.add(led)
  const setBusy = (t, busy) => {
    ledMat.emissiveIntensity = busy ? (Math.floor(t * 5) % 2 ? 2.4 : 0.3) : 0.6
    ledMat.emissive.set(busy ? '#ffb020' : '#3f6')
    lcdMat.emissiveIntensity = busy ? 0.6 : 0.25
  }
  shadowAll(group, true, true)
  return { group, setBusy, mouth: { y: mouthY, z: D / 2, w: W * 0.78 }, size: { W, H, D } }
}

/** 一张照片：宽 w，按 4:3 的图 + 白边。弯曲量 bend（-1..1） */
export function createPrint(THREE, { w = 6, aspect = 4 / 3, map = null } = {}) {
  const border = w * 0.05
  const iw = w - border * 2
  const ih = iw / aspect
  const h = ih + border * 2 + w * 0.12 // 下边宽一点（拍立得风）
  const geo = new THREE.PlaneGeometry(w, h, 8, 8)
  const base = geo.attributes.position.array.slice()
  // UV：图片只占中间那块 —— 用两层：白纸 + 图
  const paper = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.6, side: THREE.DoubleSide }))
  const igeo = new THREE.PlaneGeometry(iw, ih, 8, 8)
  const ibase = igeo.attributes.position.array.slice()
  const img = new THREE.Mesh(igeo, new THREE.MeshStandardMaterial({ map, roughness: 0.35, color: '#ffffff' }))
  const imgY = (h - ih) / 2 - border
  img.position.set(0, imgY, 0.012)
  const group = new THREE.Group()
  group.add(paper, img)
  paper.castShadow = img.castShadow = true
  paper.receiveShadow = img.receiveShadow = true
  /** 纸弯一点：沿长边弯成弧（掉落时摆动） */
  const bend = (b) => {
    const apply = (g, src, oy) => {
      const p = g.attributes.position
      for (let i = 0; i < p.count; i++) {
        const y = src[i * 3 + 1] + oy
        p.setZ(i, src[i * 3 + 2] + b * (y * y) * 0.04 + (oy ? 0 : 0))
      }
      p.needsUpdate = true
      g.computeVertexNormals()
    }
    apply(geo, base, 0)
    apply(igeo, ibase, imgY)
  }
  return { group, w, h, bend, setMap: (m) => ((img.material.map = m), (img.material.needsUpdate = true)) }
}
