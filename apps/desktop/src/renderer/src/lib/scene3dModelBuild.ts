/**
 * 模型导入成节点（纯函数，不碰工程、不碰界面）：scene3dModel.ts 的导入、白色办公室（glassesOfficeScene.ts）搭场景都用它。
 * 规则见 scene3dModel.ts 文件头。
 */
import { EB7_BODIES, TOON_KID_FILE, XIAOJU_FILE, lowpolyName, officeName, type MaterialInfo, type ModelAsset, type ModelNodeInfo, type TextureSlot } from '@kb/preview-engine'
import type { Scene3d } from '@kb/project-schema'
import { addNode, attachToScene, connect, createGroup, exposePort, mainChain, setParam } from './scene3dGraph'
const MM = 1000
const DEG = Math.PI / 180

export const SLOT_PORT: Record<TextureSlot, string> = {
  map: 'baseColor',
  normalMap: 'normal',
  roughnessMap: 'roughness',
  metalnessMap: 'metallic',
  emissiveMap: 'emissive',
  aoMap: 'ao',
  alphaMap: 'alpha'
}

export function baseName(path: string): string {
  // 内置天体：显示中文名（builtin:planet-earth → 地球）
  const planet = /^builtin:planet-([a-z]+)$/.exec(path)?.[1]
  if (planet) return EB7_BODIES.find((b) => b.id === planet)?.cn ?? planet
  // 内置低多边形模型（三渲二场景小件）、简笔小人
  const lowpoly = lowpolyName(path)
  if (lowpoly) return lowpoly
  // 内置办公家具（白色办公室）
  const office = officeName(path)
  if (office) return office
  if (path === XIAOJU_FILE) return '小桔'
  if (path === TOON_KID_FILE) return '简笔小人'
  return (path.split(/[\\/]/).pop() ?? path).replace(/\.[a-z0-9]+$/i, '')
}

export const round = (value: number, digits = 3): number => {
  const k = 10 ** digits
  return Math.round(value * k) / k
}

export type Vec3 = [number, number, number]

/** 材质 → 模型节点参数（只写和默认值不一样的） */
export function materialParams(info: MaterialInfo | null): Record<string, number | string | boolean> {
  if (!info) return {}
  const out: Record<string, number | string | boolean> = {}
  if (info.color.toLowerCase() !== '#ffffff') out.color = info.color
  if (info.metalness !== 0) out.metalness = round(info.metalness * 100, 1)
  if (Math.abs(info.roughness - 0.5) > 1e-4) out.roughness = round(info.roughness * 100, 1)
  if (info.emissive.toLowerCase() !== '#000000') out.emissive = info.emissive
  if (Math.abs(info.emissiveIntensity - 1) > 1e-4) out.emissiveStrength = round(info.emissiveIntensity * 100, 1)
  if (info.opacity < 0.9999) out.opacity = round(info.opacity * 100, 1)
  if (info.alphaMode !== 'opaque') out.alphaMode = info.alphaMode
  if (info.alphaMode === 'mask') out.alphaCutoff = round(info.alphaCutoff * 100, 1)
  if (info.doubleSided) out.doubleSided = true
  if (!info.vertexColors) out.vertexColors = false
  if (Math.abs(info.normalScale - 1) > 1e-4) out.normalStrength = round(info.normalScale * 100, 1)
  if (Math.abs(info.aoIntensity - 1) > 1e-4) out.aoStrength = round(info.aoIntensity * 100, 1)
  return out
}

/** 位置（毫米）/ 旋转 / 缩放 → 节点参数（存的是场景的轴；只写非默认的） */
function transformParams(position: Vec3, rotation: Vec3, scale: Vec3, uniform = 1): Record<string, number> {
  const out: Record<string, number> = {}
  const axes = ['X', 'Y', 'Z'] as const
  axes.forEach((axis, i) => {
    const p = round(position[i] as number, 2)
    const r = round(rotation[i] as number, 3)
    const s = round((scale[i] as number) * 100, 3)
    if (p) out[`position${axis}`] = p
    if (r) out[`rotation${axis}`] = r
    if (s !== 100) out[`scale${axis}`] = s
  })
  if (Math.abs(uniform - 1) > 1e-6) out.scale = round(uniform * 100, 4)
  return out
}

export type Built = { graph: Scene3d; created: string[]; root: string; models: number; textures: number; lights: number; group: string | null }

/**
 * 按读进来的模型往节点图里加节点（纯函数，不碰工程）。at = 节点区里放在哪儿；level = 放进哪一层（节点区当前的组）；
 * comp = 画面尺寸（自动缩放到画面里看得见）
 */
export function buildModelImport(
  graph: Scene3d,
  asset: ModelAsset,
  at: { x: number; y: number },
  level: string | null,
  comp: { width: number; height: number },
  /** 按真实尺寸摆在这里（毫米、绕 Y 转的度数、等比缩放 1 = 原大），不自动缩放、不挪到原点（搭场景用：办公桌放地上） */
  placement?: { position: Vec3; rotationY?: number; scale?: number; name?: string }
): Built {
  let g = graph
  const created: string[] = []
  const add = (type: string, x: number, y: number, name: string | undefined, params: Record<string, number | string | boolean>): string => {
    const result = addNode(g, type, x, y, { name, params, group: level })
    g = result.graph
    created.push(result.id)
    return result.id
  }
  // 整体缩放：模型最长的一边占画面短边的 60%（场景 1 毫米 = 1 像素），中心放到原点
  const min = asset.bounds.min
  const max = asset.bounds.max
  const extent = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]) * MM
  const fit = placement ? (placement.scale ?? 1) : extent > 1e-6 ? Number(((0.6 * Math.min(comp.width, comp.height)) / extent).toPrecision(3)) : 1
  const center: Vec3 = placement ? [0, 0, 0] : [((min[0] + max[0]) / 2) * MM, ((min[1] + max[1]) / 2) * MM, ((min[2] + max[2]) / 2) * MM]
  const rootName = placement?.name ?? baseName(asset.path)
  const file = asset.path
  // 纹理节点：同一张图、同样贴法的共用一个
  const textures = new Map<string, string>()
  let textureRow = 0
  const textureFor = (map: NonNullable<MaterialInfo['maps'][TextureSlot]>, x: number, y: number): string => {
    const key = [map.index, map.repeat.join(','), map.offset.join(','), round(map.rotation, 3), map.channel, map.wrap].join('|')
    const hit = textures.get(key)
    if (hit) return hit
    const params: Record<string, number | string | boolean> = { source: 'model', modelFile: file, textureIndex: map.index }
    if (Math.abs(map.repeat[0] - 1) > 1e-6) params.repeatX = round(map.repeat[0], 4)
    if (Math.abs(map.repeat[1] - 1) > 1e-6) params.repeatY = round(map.repeat[1], 4)
    if (map.offset[0]) params.offsetX = round(map.offset[0], 4)
    if (map.offset[1]) params.offsetY = round(map.offset[1], 4)
    if (map.rotation) params.rotation = round(map.rotation, 3)
    if (map.channel) params.uvChannel = map.channel
    if (map.wrap !== 'repeat') params.wrap = map.wrap
    const id = add('texture', x, y + textureRow * 4, `纹理 ${map.index + 1}`, params)
    textures.set(key, id)
    textureRow += 1
    return id
  }
  let row = 0
  let models = 0
  let lights = 0
  const ROW = 64
  const COL = 190
  /** 一块网格 → 模型节点（左边接好纹理） */
  const modelNode = (partId: string, name: string, x: number, transform: Record<string, number>): string => {
    const info = asset.materialOf(partId)
    const y = at.y + row * ROW
    row += 1
    const id = add('model', x, y, name, { file, part: partId, ...transform, ...materialParams(info) })
    models += 1
    for (const [slot, map] of Object.entries(info?.maps ?? {}) as Array<[TextureSlot, MaterialInfo['maps'][TextureSlot]]>) {
      if (!map) continue
      const tex = textureFor(map, x - COL, y)
      g = connect(g, [tex, 'texture'], [id, SLOT_PORT[slot]])
    }
    return id
  }
  /** 文件里的一个物体 → 节点（返回它的 3D 场景口所在的节点；什么都没有返回 null） */
  const visit = (node: ModelNodeInfo, depth: number): string | null => {
    const x = at.x + depth * COL + COL * 2
    const position: Vec3 = [node.position[0] * MM, node.position[1] * MM, node.position[2] * MM]
    if (node.light) {
      const light = node.light
      const params: Record<string, number | string | boolean> = {
        light: light.kind,
        color: light.color,
        intensity: round(light.intensity, 4),
        ...transformParams(position, node.rotation, [1, 1, 1])
      }
      for (const axis of ['X', 'Y', 'Z']) delete params[`scale${axis}`]
      if (light.range > 0) params.range = round(light.range * MM, 1)
      if (light.kind === 'spot') {
        params.angle = round(light.angle, 2)
        params.blend = round(light.blend * 100, 1)
      }
      // glTF 里灯没有「投不投影」这一项（读出来总是不投）：按默认的投影；Blender 里的灯默认也投影。FBX 写了才照着来
      if (!light.castShadow && asset.format !== 'gltf') params.castShadow = false
      const y = at.y + row * ROW
      row += 1
      lights += 1
      return add('light', x + COL * 2, y, node.name || '灯光', params)
    }
    const children = node.children.map((child) => visit(child, depth + 1)).filter((id): id is string => Boolean(id))
    if (node.parts.length === 1 && !children.length) {
      return modelNode(node.parts[0] as string, node.name || '模型', x + COL * 2, transformParams(position, node.rotation, node.scale))
    }
    const parts = node.parts.map((part) => modelNode(part, asset.parts.get(part)?.name ?? node.name ?? '模型', x + COL * 2, {}))
    const inside = [...parts, ...children]
    if (!inside.length) return null
    const y = at.y + Math.max(0, row - inside.length / 2) * ROW
    const empty = add('empty', x + COL, y, node.name || '空物体', { ...transformParams(position, node.rotation, node.scale), displaySize: 150 })
    inside.forEach((child, i) => {
      g = connect(g, [child, 'scene'], [empty, `in${i + 1}`])
    })
    return empty
  }
  const tops = asset.nodes.map((node) => visit(node, 1)).filter((id): id is string => Boolean(id))
  const single = tops.length === 1 && models === 1 && !lights && g.nodes.find((node) => node.id === tops[0])?.type === 'model'
  let root: string
  const shift: Vec3 = placement?.position ?? [0, 0, 0]
  const turn = placement?.rotationY ?? 0
  if (single) {
    // 只有一块：直接把整体缩放、居中写在模型节点自己身上
    root = tops[0] as string
    const node = g.nodes.find((item) => item.id === root)
    const p = (key: string, fallback: number): number => (typeof node?.params?.[key] === 'number' ? (node.params[key] as number) : fallback)
    for (const [i, axis] of (['X', 'Y', 'Z'] as const).entries()) {
      g = setParam(g, root, `position${axis}`, round((p(`position${axis}`, 0) - (center[i] as number)) * fit + (shift[i] as number), 2))
    }
    if (turn) g = setParam(g, root, 'rotationY', round(p('rotationY', 0) + turn, 3))
    g = setParam(g, root, 'scale', round(fit * 100, 4))
  } else {
    root = add('empty', at.x + COL * 2, at.y + Math.max(0, row / 2 - 1) * ROW, `根 · ${rootName}`, {
      ...transformParams([-center[0] * fit + shift[0], -center[1] * fit + shift[1], -center[2] * fit + shift[2]], [0, turn, 0], [1, 1, 1], fit),
      displaySize: placement ? 300 : Math.round(Math.min(comp.width, comp.height) * 0.4)
    })
    // 根空物体放在最右边
    g = { ...g, nodes: g.nodes.map((node) => (node.id === root ? { ...node, x: at.x + COL * 8 } : node)) }
    tops.forEach((child, i) => {
      g = connect(g, [child, 'scene'], [root, `in${i + 1}`])
    })
  }
  // 文件里的摄像机：建一个摄像机节点（没接上，要用的话接到渲染3D 的摄像机口）
  let cameraId: string | null = null
  const cameraNode = (function find(nodes: ModelNodeInfo[]): ModelNodeInfo | null {
    for (const node of nodes) {
      if (node.camera) return node
      const hit = find(node.children)
      if (hit) return hit
    }
    return null
  })(asset.nodes)
  if (cameraNode?.camera) {
    const pose = asset.cameraPose(cameraNode.path)
    if (pose) {
      const pos: Vec3 = [
        (pose.position[0] * MM - center[0]) * fit,
        (pose.position[1] * MM - center[1]) * fit,
        (pose.position[2] * MM - center[2]) * fit
      ]
      const fov = cameraNode.camera.fov * DEG
      const focal = (36 * (comp.height / 2)) / (comp.width * Math.tan(fov / 2))
      cameraId = add('camera', at.x + COL * 8, at.y - 120, cameraNode.name || 'Blender 摄像机', {
        focal: round(Math.min(1000, Math.max(1, focal)), 2),
        positionX: round(pos[0], 2),
        positionY: round(pos[1], 2),
        positionZ: round(pos[2], 2),
        rotationX: round(pose.rotation[0], 3),
        rotationY: round(pose.rotation[1], 3),
        rotationZ: round(pose.rotation[2], 3)
      })
    }
  }
  // 接进主链的合并3D（一样远时在最上面）
  g = attachToScene(g, root)
  let group: string | null = null
  if (!single) {
    // 摄像机不进组（要接到渲染3D 上，放在外面好找）
    const grouped = createGroup(
      g,
      created.filter((id) => id !== cameraId),
      level,
      rootName
    )
    if (grouped) {
      group = grouped.id
      g = exposePort(grouped.graph, grouped.id, { dir: 'out', node: root, port: 'scene', label: '3D 场景' })
      // 组放在主链合并3D 的左边
      const merge = mainChain(g).merge
      const gx = merge && (merge.group ?? null) === level ? (merge.x ?? 0) - 200 : at.x
      const gy = merge && (merge.group ?? null) === level ? (merge.y ?? 0) - 90 : at.y
      g = { ...g, nodes: g.nodes.map((node) => (node.id === grouped.id ? { ...node, x: Math.round(gx), y: Math.round(gy) } : node)) }
    }
  }
  return { graph: g, created, root, models, textures: textures.size, lights, group }
}

