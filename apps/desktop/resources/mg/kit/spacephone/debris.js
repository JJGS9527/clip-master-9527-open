/**
 * 太空手机 —— 碎石：几种不规则石块（二十面体 + 噪声起伏）做实例化，每块自己慢慢转、慢慢漂。
 *   createDebris：一片碎石带（中心 center、半径 radius，离中心 minR 以内不放 —— 那里是手机）
 *   createSpray：咬下去那一刻从嘴边喷出来的碎块（往外飞、越飞越慢）
 */
import { TAU, clamp, c01, hash } from '../dicelife/common.js'

function rockGeometry(THREE, seed, detail = 2) {
  const g = new THREE.IcosahedronGeometry(1, detail)
  const p = g.attributes.position
  const v = new THREE.Vector3()
  const sx = 0.7 + hash(seed * 3.1) * 0.6
  const sy = 0.55 + hash(seed * 5.7) * 0.5
  const sz = 0.7 + hash(seed * 7.3) * 0.5
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    const n =
      Math.sin(v.x * 3.1 + seed) * Math.sin(v.y * 2.7 + seed * 2) * Math.sin(v.z * 3.3 + seed * 3) * 0.22 +
      Math.sin(v.x * 7.7 + seed * 5) * Math.sin(v.y * 6.9) * Math.sin(v.z * 8.1 + seed) * 0.07
    // 削掉一块（像撞碎的断面）
    const cut = v.x * Math.cos(seed) + v.y * Math.sin(seed) > 0.55 ? 0.82 : 1
    v.multiplyScalar((1 + n) * cut)
    p.setXYZ(i, v.x * sx, v.y * sy, v.z * sz)
  }
  g.computeVertexNormals()
  return g
}

export function createDebris(THREE, { count = 800, center = new THREE.Vector3(), radius = 2.5, minR = 0.06, size = [0.003, 0.06], flat = 0.55, seed = 1, map = null, kinds = 4, detail = 2 } = {}) {
  const group = new THREE.Group()
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', map, roughness: 0.96, metalness: 0.0, bumpMap: map, bumpScale: 0.6 })
  const per = Math.ceil(count / kinds)
  const items = []
  const meshes = []
  for (let k = 0; k < kinds; k++) {
    const mesh = new THREE.InstancedMesh(rockGeometry(THREE, seed * 13 + k * 7.1, detail), mat, per)
    mesh.frustumCulled = false
    const col = new THREE.Color()
    for (let i = 0; i < per; i++) {
      const s = seed * 1000 + k * 137 + i
      // 体积里均匀分布（压扁一点，像一条带）；离中心太近的推开
      const u = hash(s * 1.1) * 2 - 1
      const th = hash(s * 2.3) * TAU
      const rr = radius * Math.cbrt(hash(s * 3.7) * 0.98 + 0.02)
      let x = Math.sqrt(1 - u * u) * Math.cos(th) * rr
      let y = u * rr * flat
      let z = Math.sqrt(1 - u * u) * Math.sin(th) * rr
      const r = Math.hypot(x, y, z)
      if (r < minR) {
        const f = (minR * (1 + hash(s * 9.1))) / Math.max(r, 1e-6)
        x *= f
        y *= f
        z *= f
      }
      // 大小：小的多、大的少
      const sz = size[0] * Math.pow(size[1] / size[0], Math.pow(hash(s * 5.9), 2.4))
      items.push({
        mesh,
        i,
        p: new THREE.Vector3(center.x + x, center.y + y, center.z + z),
        v: new THREE.Vector3(hash(s * 6.1) - 0.5, hash(s * 6.7) - 0.5, hash(s * 7.3) - 0.5).multiplyScalar(sz * 0.08),
        axis: new THREE.Vector3(hash(s * 8.1) - 0.5, hash(s * 8.7) - 0.5, hash(s * 9.3) - 0.5).normalize(),
        w: (0.05 + hash(s * 4.4) * 0.35) * (hash(s * 2.2) > 0.5 ? 1 : -1),
        a0: hash(s * 3.3) * TAU,
        s: sz
      })
      const g = 0.55 + hash(s * 11.3) * 0.4
      col.setRGB(g * (0.98 + hash(s * 12.1) * 0.1), g * 0.95, g * (0.88 + hash(s * 13.7) * 0.08))
      mesh.setColorAt(i, col)
    }
    mesh.instanceColor.needsUpdate = true
    group.add(mesh)
    meshes.push(mesh)
  }
  const m4 = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const pp = new THREE.Vector3()
  const sc = new THREE.Vector3()
  return {
    group,
    items,
    update(t, { hideNear = null, hideR = 0 } = {}) {
      for (const it of items) {
        pp.copy(it.p).addScaledVector(it.v, t)
        q.setFromAxisAngle(it.axis, it.a0 + it.w * t)
        let s = it.s
        if (hideNear && pp.distanceTo(hideNear) < hideR) s = 0
        sc.setScalar(s)
        m4.compose(pp, q, sc)
        it.mesh.setMatrixAt(it.i, m4)
      }
      for (const m of meshes) m.instanceMatrix.needsUpdate = true
    }
  }
}

/** 咬下去喷出来的碎块：t0 喷出，从 origin 沿 dir 附近的锥里飞出，速度按指数衰减 */
export function createSpray(THREE, { count = 260, map = null, size = [0.01, 0.09], seed = 5 } = {}) {
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', map, roughness: 0.95, bumpMap: map, bumpScale: 0.5 })
  const mesh = new THREE.InstancedMesh(rockGeometry(THREE, seed * 3.3, 1), mat, count)
  mesh.frustumCulled = false
  const col = new THREE.Color()
  const items = []
  for (let i = 0; i < count; i++) {
    const s = seed * 777 + i
    // 一部分是地球的碎片（蓝绿 / 土色），一部分是嘴边的月面石头
    const earthy = hash(s * 1.9) > 0.55
    if (earthy) col.setHSL(hash(s * 2.1) > 0.5 ? 0.33 + hash(s) * 0.08 : 0.07 + hash(s) * 0.05, 0.35, 0.32 + hash(s * 3) * 0.2)
    else col.setRGB(0.62, 0.6, 0.56)
    mesh.setColorAt(i, col)
    items.push({
      dir: new THREE.Vector3(hash(s * 4.1) - 0.5, hash(s * 4.7) - 0.5, hash(s * 5.3) - 0.5).normalize(),
      speed: 0.6 + Math.pow(hash(s * 6.1), 2) * 2.4,
      s: size[0] * Math.pow(size[1] / size[0], Math.pow(hash(s * 7.7), 2)),
      axis: new THREE.Vector3(hash(s * 8.1) - 0.5, hash(s * 8.7) - 0.5, hash(s * 9.3) - 0.5).normalize(),
      w: 0.8 + hash(s * 9.9) * 2.5
    })
  }
  mesh.instanceColor.needsUpdate = true
  const m4 = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const p = new THREE.Vector3()
  const sc = new THREE.Vector3()
  const d = new THREE.Vector3()
  return {
    mesh,
    /** dir：主喷射方向（单位向量），spread 锥的张开程度 */
    update(t, t0, origin, dir, spread = 0.9, tau = 1.6) {
      const dt = t - t0
      mesh.visible = dt > 0
      if (dt <= 0) return
      const travel = tau * (1 - Math.exp(-dt / tau))
      for (let i = 0; i < items.length; i++) {
        const it = items[i]
        d.copy(dir).addScaledVector(it.dir, spread).normalize()
        p.copy(origin).addScaledVector(d, it.speed * travel)
        q.setFromAxisAngle(it.axis, it.w * dt)
        sc.setScalar(it.s * clamp(dt / 0.15, 0, 1))
        m4.compose(p, q, sc)
        mesh.setMatrixAt(i, m4)
      }
      mesh.instanceMatrix.needsUpdate = true
    }
  }
}

export { c01 }
