/**
 * 骰子人生 —— 桌子和屋子：一张实木大桌（桌面 + 正面整块挡板 + 两侧板，像草图里那只大方盒），
 * 地板（深色木地板，照片掉在这里），远处是黑的（干净，不加雾）。
 * 世界坐标：桌面 y = 0，地面 y = -height；桌子正面朝 +z。
 */
import { woodTex, mats, shadowAll } from './common.js'

export function createDesk(THREE, opts = {}) {
  const M = mats(THREE)
  const W = opts.w ?? 110
  const D = opts.d ?? 44
  const Ht = opts.h ?? 28
  const group = new THREE.Group()
  group.name = 'desk'
  const topTex = woodTex(THREE, { base: '#6a4428', dark: '#3a2312', seed: 41, w: 2048, h: 1024, rings: 90 })
  const top = new THREE.Mesh(new THREE.BoxGeometry(W, 1.6, D), new THREE.MeshPhysicalMaterial({ map: topTex, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.25 }))
  top.position.y = -0.8
  group.add(top)
  const sideTex = woodTex(THREE, { base: '#5a3820', dark: '#2e1a0c', seed: 43, w: 1024, h: 512, rings: 50 })
  const sideMat = new THREE.MeshPhysicalMaterial({ map: sideTex, roughness: 0.5, clearcoat: 0.4, clearcoatRoughness: 0.35 })
  // 正面挡板（往里缩一点），两侧板
  const front = new THREE.Mesh(new THREE.BoxGeometry(W - 3, Ht - 1.6, 1.2), sideMat)
  front.position.set(0, -1.6 - (Ht - 1.6) / 2, D / 2 - 2.2)
  group.add(front)
  for (const sx of [-1, 1]) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(1.6, Ht - 1.6, D - 2), sideMat)
    s.position.set(sx * (W / 2 - 1.6), -1.6 - (Ht - 1.6) / 2, 0)
    group.add(s)
  }
  // 桌沿一圈细线脚
  const lip = new THREE.Mesh(new THREE.BoxGeometry(W + 0.3, 0.3, D + 0.3), M.darkBrass)
  lip.position.y = -1.75
  lip.material = new THREE.MeshStandardMaterial({ color: '#2e1a0c', roughness: 0.6 })
  group.add(lip)
  // 地板
  const floorTex = woodTex(THREE, { base: '#2a1d14', dark: '#120b06', seed: 51, w: 2048, h: 1024, rings: 120 })
  floorTex.wrapS = floorTex.wrapT = 1000 // RepeatWrapping
  floorTex.repeat.set(3, 3)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.7 }))
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -Ht
  group.add(floor)
  shadowAll(group, true, true)
  floor.castShadow = false
  return { group, top: 0, floorY: -Ht, size: { W, D, H: Ht }, front: D / 2 }
}
