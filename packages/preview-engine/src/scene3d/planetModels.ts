/**
 * 3D 合成的内置天体模型（builtin:planet-<天体>）：太阳、八大行星、月球。
 * 程序生成的球体（uv 已经按「贴图不翻转」排好）+ 随包的等距圆柱贴图（resources/mg/assets/planets，Solar System Scope CC BY 4.0）；
 * 土星多一块光环（环面 uv 的 x 是半径方向，正好对上 saturn-ring.png 那条横条），太阳用自发光。
 * 导入时和普通模型文件一样建模型节点 + 纹理节点（见 renderer/lib/scene3dModel.ts），之后就是普通的模型，能摆、能转、能打光。
 */
import * as THREE from 'three'
import { EB7_BODIES, planetTexturePath } from '../fxEb7Planets'
import type { MaterialInfo, ModelAsset, ModelPart } from './models'

export const PLANET_MODEL_PREFIX = 'builtin:planet-'
export const PLANET_MODEL_FILES: ReadonlyArray<{ file: string; id: string; name: string }> = EB7_BODIES.map((b) => ({ file: `${PLANET_MODEL_PREFIX}${b.id}`, id: b.id, name: b.cn }))

/** 半径（米；导入时整体缩放到画面里看得见，这里只定比例） */
const R = 0.5
const RING_IN = 1.24
const RING_OUT = 2.27

function sphere(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(R, 128, 64)
  // three 的球 v = 1 在北极；内置模型按 glTF 的规矩贴图不翻转（图的第一行 = v 0），所以把 v 倒过来
  const uv = g.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i))
  uv.needsUpdate = true
  return g
}

/** 光环：平放在赤道面上，uv.x = 从内圈到外圈 */
function ring(): THREE.BufferGeometry {
  const g = new THREE.RingGeometry(R * RING_IN, R * RING_OUT, 192, 1)
  const pos = g.attributes.position as THREE.BufferAttribute
  const uv = g.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const r = Math.hypot(pos.getX(i), pos.getY(i))
    uv.setXY(i, (r / R - RING_IN) / (RING_OUT - RING_IN), 0.5)
  }
  uv.needsUpdate = true
  g.rotateX(-Math.PI / 2)
  return g
}

const baseMaterial = (name: string): MaterialInfo => ({
  name,
  color: '#ffffff',
  metalness: 0,
  roughness: 0.92,
  emissive: '#000000',
  emissiveIntensity: 1,
  opacity: 1,
  alphaMode: 'opaque',
  alphaCutoff: 0.5,
  doubleSided: false,
  vertexColors: false,
  normalScale: 1,
  aoIntensity: 1,
  maps: {}
})

const MAP = (index: number): NonNullable<MaterialInfo['maps']['map']> => ({ index, repeat: [1, 1], offset: [0, 0], rotation: 0, channel: 0, wrap: 'repeat' })

/** texture(path) 由 models.ts 给：建一张贴图，图读完通知重画 */
export function buildPlanetAsset(file: string, texture: (path: string, repeat: boolean) => THREE.Texture): ModelAsset {
  const id = file.slice(PLANET_MODEL_PREFIX.length)
  const b = EB7_BODIES.find((x) => x.id === id)
  if (!b) throw new Error(`没有这个内置天体：${id}`)
  const parts = new Map<string, ModelPart>()
  const add = (pid: string, name: string, geometry: THREE.BufferGeometry): void => {
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
    parts.set(pid, { id: pid, name, geometry, material: null })
  }
  add('body', b.cn, sphere())
  const textures: THREE.Texture[] = [texture(planetTexturePath(b.id), true)]
  if (b.ring) {
    add('ring', `${b.cn}光环`, ring())
    textures.push(texture(planetTexturePath(b.id, 'ring'), false))
  }
  const materialOf = (partId: string): MaterialInfo | null => {
    if (partId === 'body') {
      const m = baseMaterial(b.cn)
      m.maps.map = MAP(0)
      if (b.id === 'sun') {
        m.emissive = '#ffffff'
        m.emissiveIntensity = 1.6
        m.maps.emissiveMap = MAP(0)
      }
      return m
    }
    if (partId === 'ring') {
      const m = baseMaterial(`${b.cn}光环`)
      m.alphaMode = 'blend'
      m.doubleSided = true
      m.roughness = 0.8
      m.maps.map = { ...MAP(1), wrap: 'clamp' }
      return m
    }
    return null
  }
  const tiltDeg = Math.min(30, Math.abs(b.tilt)) * Math.sign(b.tilt || 1)
  const extent = b.ring ? R * RING_OUT : R
  return {
    path: file,
    format: 'gltf',
    parts,
    partOrder: [...parts.keys()],
    // 一个物体：星体（土星再加光环），自转轴按真实倾角歪着（天王星那种躺平的只歪 30°，免得一放进来就侧着）
    nodes: [
      {
        path: b.id,
        name: b.cn,
        position: [0, 0, 0],
        // 往镜头这边俯一点（默认摄像机平视：不俯的话土星光环正好是侧面一条线，看不见）
        rotation: [b.ring ? 22 : b.pitch, 0, -tiltDeg],
        scale: [1, 1, 1],
        parts: [...parts.keys()],
        light: null,
        camera: null,
        children: []
      }
    ],
    textures,
    bounds: { min: [-extent, -R, -extent], max: [extent, R, extent] },
    animations: 0,
    materialOf,
    cameraPose: () => null
  }
}
