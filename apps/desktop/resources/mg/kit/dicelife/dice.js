/**
 * 骰子人生 —— 骰子：圆角立方体，象牙白，凹点（一点、四点是红的，中式骰子）。
 * 六个面各用一张点数贴图；faces[面序号] = 点数（面序号 0 +x、1 -x、2 +y、3 -y、4 +z、5 -z，同 BoxGeometry），
 * 物理烘焙按「停下时朝上的面」重排过的点数表就从这里传进来。
 *
 *   const d = createDie(THREE, { size: 0.44, faces: [3,4,1,6,2,5] })
 *   d.mesh.position… / quaternion…
 */
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { TAU, canvasTex } from './common.js'

const PIPS = {
  1: [[0.5, 0.5]],
  2: [[0.27, 0.27], [0.73, 0.73]],
  3: [[0.25, 0.25], [0.5, 0.5], [0.75, 0.75]],
  4: [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]],
  5: [[0.25, 0.25], [0.75, 0.25], [0.5, 0.5], [0.25, 0.75], [0.75, 0.75]],
  6: [[0.27, 0.23], [0.73, 0.23], [0.27, 0.5], [0.73, 0.5], [0.27, 0.77], [0.73, 0.77]]
}

const cache = new Map()
/** 一个点数面的颜色贴图 + 凹凸图（缓存，同样的面共用） */
function faceMaps(THREE, v, style) {
  const key = `${v}|${style.body}|${style.pip}|${style.red}`
  if (cache.has(key)) return cache.get(key)
  const S = 256
  const pips = PIPS[v]
  const r = v === 1 ? 0.15 : 0.085
  const red = v === 1 || v === 4
  const map = canvasTex(THREE, S, S, (g) => {
    g.fillStyle = style.body
    g.fillRect(0, 0, S, S)
    // 牙白的一点点不均匀
    const rg = g.createRadialGradient(S * 0.45, S * 0.4, S * 0.1, S / 2, S / 2, S * 0.75)
    rg.addColorStop(0, 'rgba(255,255,255,0.12)')
    rg.addColorStop(1, 'rgba(120,90,40,0.10)')
    g.fillStyle = rg
    g.fillRect(0, 0, S, S)
    for (const [x, y] of pips) {
      // 凹坑：外圈一道暗边、里面填色、上沿一点高光
      g.fillStyle = 'rgba(0,0,0,0.35)'
      g.beginPath()
      g.arc(x * S, y * S, r * S * 1.12, 0, TAU)
      g.fill()
      const pg = g.createRadialGradient(x * S - r * S * 0.3, y * S - r * S * 0.3, r * S * 0.1, x * S, y * S, r * S)
      const c = red ? style.red : style.pip
      pg.addColorStop(0, c)
      pg.addColorStop(1, red ? '#5a0606' : '#000000')
      g.fillStyle = pg
      g.beginPath()
      g.arc(x * S, y * S, r * S, 0, TAU)
      g.fill()
    }
  })
  const bump = canvasTex(
    THREE,
    S,
    S,
    (g) => {
      g.fillStyle = '#fff'
      g.fillRect(0, 0, S, S)
      for (const [x, y] of pips) {
        const pg = g.createRadialGradient(x * S, y * S, 0, x * S, y * S, r * S * 1.1)
        pg.addColorStop(0, '#000')
        pg.addColorStop(0.75, '#222')
        pg.addColorStop(1, '#fff')
        g.fillStyle = pg
        g.beginPath()
        g.arc(x * S, y * S, r * S * 1.1, 0, TAU)
        g.fill()
      }
    },
    { srgb: false }
  )
  const out = { map, bump }
  cache.set(key, out)
  return out
}

export function createDie(THREE, opts = {}) {
  const size = opts.size ?? 0.44
  const faces = opts.faces || [3, 4, 1, 6, 2, 5]
  const style = { body: '#f3ead6', pip: '#1a1612', red: '#c8161a', ...(opts.style || {}) }
  const geo = new RoundedBoxGeometry(size, size, size, 4, size * 0.12)
  const mats = faces.map((v) => {
    const fm = faceMaps(THREE, v, style)
    return new THREE.MeshPhysicalMaterial({ map: fm.map, bumpMap: fm.bump, bumpScale: 1.2, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2 })
  })
  const mesh = new THREE.Mesh(geo, mats)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return { mesh, faces, size }
}
