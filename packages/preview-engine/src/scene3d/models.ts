/**
 * 3D合成的模型文件：读进来、拆成一块块（部件），给渲染和导入用。
 *
 * - 支持 glTF / GLB（Blender 自带的导出器，首选）、FBX、OBJ（带 MTL）。Blender 工程（.blend）由主进程调本机的 Blender
 *   转成 GLB 再读（见 main/blenderService.ts），这里只认转好的文件。
 * - 一个模型节点画文件里的一块：文件里每个网格是一块；一个物体用了几种材质时按材质再分开（每种一块）。
 *   部件编号 = 从文件根往下的子节点序号（「0/2/1」），按材质分开的再加「#序号」—— 同一个文件永远是同一套编号。
 * - 几何体、贴图读一次，整个程序共用（成片的渲染器和 3D 视口各自往显卡上传一份）；材质由用的地方按节点参数自己建。
 * - 文件都走 kb-media 协议读（主进程按白名单放行）；glTF 里引用的 .bin、贴图按 glTF 所在的目录找。
 * - 读的时候不阻塞画面：还没读完的模型先不画，读完通知一声（onScene3dAssetsChanged），预览补画；导出先等读完。
 *
 * 模型节点画的是静止的模型：骨骼动画、形变动画不播（按文件里的静止姿态），动起来靠节点上的关键帧。
 * 带骨骼的角色走「骨骼角色」节点（rig）：整份读进来（骨骼、蒙皮、动画都留着，见 rigSource / rig.ts）。
 */
import * as THREE from 'three'
import { GLTFLoader, type GLTF, type GLTFParser } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'
import { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader.js'
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { previewLog } from '../previewLog'
import { buildCharacterAsset } from './characterModel'
import { CHARACTER_MODEL_FILE } from './characterShape'
import { PLANET_MODEL_FILES, buildPlanetAsset } from './planetModels'
import { LOWPOLY_MODELS, buildLowpolyAsset } from './lowpolyModels'
import { OFFICE_MODELS, buildOfficeAsset } from './officeModels'
import { TOON_KID_FILE, buildToonKid } from './rigKid'
import { XIAOJU_FILE } from './xiaoju'
import type { LightKind, TextureSlot, Vec3 } from './evaluate'

export type ModelFormat = 'gltf' | 'fbx' | 'obj'

/** 能读的模型文件后缀（.blend 要先转，见主进程） */
export const MODEL_EXTENSIONS = ['glb', 'gltf', 'fbx', 'obj'] as const
export const BLEND_EXTENSION = 'blend'

export function modelFormatOf(path: string): ModelFormat | null {
  const ext = /\.([a-z0-9]+)$/i.exec(path)?.[1]?.toLowerCase()
  if (ext === 'glb' || ext === 'gltf') return 'gltf'
  if (ext === 'fbx') return 'fbx'
  if (ext === 'obj') return 'obj'
  return null
}

export type ModelPart = {
  id: string
  /** 物体名（按材质分开的带上材质名） */
  name: string
  geometry: THREE.BufferGeometry
  /** 文件里原来的材质（导入时读颜色、贴图用；渲染不直接用它） */
  material: THREE.Material | null
}

/** 文件里一个贴图在材质里的用法（导入时建纹理节点用） */
export type MaterialMapInfo = {
  /** 模型自带的第几张图（glTF 的 textures 序号；别的格式按出现的先后） */
  index: number
  repeat: [number, number]
  offset: [number, number]
  /** 度 */
  rotation: number
  channel: number
  wrap: 'repeat' | 'mirror' | 'clamp'
}

export type MaterialInfo = {
  name: string
  /** #rrggbb（显示用的 sRGB） */
  color: string
  metalness: number
  roughness: number
  emissive: string
  emissiveIntensity: number
  opacity: number
  alphaMode: 'opaque' | 'blend' | 'mask'
  alphaCutoff: number
  doubleSided: boolean
  vertexColors: boolean
  normalScale: number
  aoIntensity: number
  maps: Partial<Record<TextureSlot, MaterialMapInfo>>
}

export type ModelLightInfo = {
  kind: LightKind
  color: string
  intensity: number
  /** 米，0 = 不限 */
  range: number
  /** 度（整个锥） */
  angle: number
  blend: number
  castShadow: boolean
}

/** 文件里的一个物体（导入时一个物体建一个空物体 / 模型节点，父子关系照搬） */
export type ModelNodeInfo = {
  path: string
  name: string
  /** 相对父物体（文件的单位，glTF 是米） */
  position: Vec3
  /** 度，YXZ */
  rotation: Vec3
  scale: Vec3
  /** 挂在这个物体上的网格块 */
  parts: string[]
  light: ModelLightInfo | null
  /** 摄像机：竖直视角（度） */
  camera: { fov: number } | null
  children: ModelNodeInfo[]
}

export type ModelAsset = {
  path: string
  format: ModelFormat
  parts: Map<string, ModelPart>
  /** 部件按文件里的先后 */
  partOrder: string[]
  /** 文件根下面的物体 */
  nodes: ModelNodeInfo[]
  /** 自带的贴图（序号见 MaterialMapInfo.index） */
  textures: THREE.Texture[]
  /** 整个模型的范围（文件的单位，按文件里的摆法） */
  bounds: { min: Vec3; max: Vec3 }
  animations: number
  materialOf: (partId: string) => MaterialInfo | null
  /** 摄像机的世界姿态（文件根坐标）：导入时建摄像机节点用 */
  cameraPose: (path: string) => { position: Vec3; rotation: Vec3 } | null
}

// ── 地址 ──

type MediaUrl = (path: string) => string
let mediaUrl: MediaUrl = (path) => path

/** 引擎建起来时登记：本机路径 → kb-media 地址（和素材同一个工厂） */
export function setScene3dMediaUrl(factory: MediaUrl): void {
  mediaUrl = factory
}

function normalizeDir(path: string): string {
  const slash = path.replace(/\\/g, '/')
  const cut = slash.lastIndexOf('/')
  return cut >= 0 ? slash.slice(0, cut + 1) : ''
}

/** 加载器给的地址：本机路径（模型旁边的 .bin、贴图）换成 kb-media；data: / blob: / 已经换过的原样用 */
function resolveResource(url: string): string {
  if (/^(data|blob|kb-media|https?):/i.test(url)) return url
  let path = url
  try {
    path = decodeURIComponent(url)
  } catch {
    // 不是编码过的就原样
  }
  return mediaUrl(path)
}

function managerFor(): THREE.LoadingManager {
  const manager = new THREE.LoadingManager()
  manager.setURLModifier((url) => resolveResource(url))
  return manager
}

// ── Draco（Blender 导出时勾了「压缩」的）：解码器的 JS 按需加载，做成 blob 地址 ──

const DRACO_FILES = new Map<string, string>()
/**
 * 整个程序共用一个 Draco 解码器（three 的建议）：每个 DRACOLoader 自己最多开 4 个 Worker、不 dispose 不会退，
 * 每读一个模型新建一个就会越积越多。解码器的 JS 用 ?raw 打进包里再做成 blob 地址：开发态（依赖预打包）和打包后都一样能读到
 */
let dracoReady: Promise<DRACOLoader | null> | null = null

function sharedDraco(): Promise<DRACOLoader | null> {
  dracoReady ??= (async () => {
    try {
      const mod = (await import('three/examples/jsm/libs/draco/gltf/draco_decoder.js?raw')) as { default: string }
      const url = URL.createObjectURL(new Blob([mod.default], { type: 'text/javascript' }))
      DRACO_FILES.set('kb-draco/draco_decoder.js', url)
      const manager = new THREE.LoadingManager()
      manager.setURLModifier((file) => DRACO_FILES.get(file) ?? file)
      const draco = new DRACOLoader(manager)
      draco.setDecoderPath('kb-draco/')
      draco.setDecoderConfig({ type: 'js' })
      return draco
    } catch (error) {
      previewLog.error('scene3d', 'Draco 解码器没加载上（压缩过的 glTF 读不了）', error, {})
      return null
    }
  })()
  return dracoReady
}

// ── 缓存 ──

type Entry = { asset: ModelAsset | null; error: string | null; job: Promise<ModelAsset | null> }
const models = new Map<string, Entry>()
type ImageEntry = { texture: THREE.Texture | null; error: string | null; job: Promise<THREE.Texture | null> }
const images = new Map<string, ImageEntry>()
let version = 0
const listeners = new Set<() => void>()
let notifyQueued = false

function bump(): void {
  version += 1
  if (notifyQueued) return
  notifyQueued = true
  queueMicrotask(() => {
    notifyQueued = false
    for (const listener of [...listeners]) {
      try {
        listener()
      } catch (error) {
        previewLog.error('scene3d', '模型读完通知时出错', error, {})
      }
    }
  })
}

/** 有模型 / 贴图读完了（或读失败了）：版本号加一。按帧缓存的画面要带上它 */
export function scene3dAssetsVersion(): number {
  return version
}

export function onScene3dAssetsChanged(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

// ── 内置模型（程序生成，不读文件：路径以 builtin: 开头） ──

/** 内置天体的贴图：图片文件做一张贴图，读完通知重画（随包贴图，读不到就是白球） */
function builtinTexture(path: string, repeat: boolean): THREE.Texture {
  const texture = new THREE.Texture()
  texture.colorSpace = THREE.SRGBColorSpace
  texture.flipY = false
  texture.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping
  texture.anisotropy = 8
  if (!path) return texture
  // 图读完之前 embeddedTexture 返回 null：渲染那边第一次同步会 clone 这张贴图，没图的时候 clone 出来的就一直是空的（画成黑球）
  texture.userData.pending = true
  const job = new Promise<void>((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.decoding = 'async'
    img.onload = () => {
      texture.image = img
      texture.needsUpdate = true
      texture.userData.pending = false
      bump()
      resolve()
    }
    img.onerror = () => {
      texture.userData.pending = false
      previewLog.warn('scene3d', '内置天体贴图读不出来', { 文件: path })
      bump()
      resolve()
    }
    img.src = mediaUrl(path)
  })
  builtinTextureJobs.add(job)
  void job.then(() => builtinTextureJobs.delete(job))
  return texture
}

/** 还没读完的内置天体贴图（导出前等它们，见 pendingScene3dFiles） */
const builtinTextureJobs = new Set<Promise<void>>()

const BUILTIN_MODELS: Record<string, () => ModelAsset> = {
  [CHARACTER_MODEL_FILE]: buildCharacterAsset,
  // 三维动效：太阳、八大行星、月球（planetModels.ts）
  ...Object.fromEntries(PLANET_MODEL_FILES.map((p) => [p.file, () => buildPlanetAsset(p.file, builtinTexture)])),
  // 三维动效：三渲二场景的低多边形小件（lowpolyModels.ts）
  ...Object.fromEntries(LOWPOLY_MODELS.map((p) => [p.file, () => buildLowpolyAsset(p.file)])),
  // 白色办公室：办公桌、笔记本电脑、办公椅、咖啡杯、小盆栽（officeModels.ts：照片感 PBR、真实尺寸）
  ...Object.fromEntries(OFFICE_MODELS.map((p) => [p.file, () => buildOfficeAsset(p.file)]))
}

export function isBuiltinModel(path: string): boolean {
  return path.startsWith('builtin:')
}

/** 内置模型第一次用到时当场建好放进缓存（同步，不用等）；不是内置模型返回 null */
function builtinEntry(path: string): Entry | null {
  if (!isBuiltinModel(path)) return null
  const build = BUILTIN_MODELS[path]
  let entry: Entry
  if (!build) {
    entry = { asset: null, error: '不认识的内置模型', job: Promise.resolve(null) }
  } else {
    try {
      const asset = build()
      entry = { asset, error: null, job: Promise.resolve(asset) }
      previewLog.info('scene3d', '内置模型已生成', { 模型: path, 部件: asset.partOrder.length })
    } catch (error) {
      entry = { asset: null, error: error instanceof Error ? error.message : String(error), job: Promise.resolve(null) }
      previewLog.error('scene3d', '内置模型生成失败', error, { 模型: path })
    }
  }
  models.set(path, entry)
  return entry
}

/** 读好了的模型；还没读就开始读、先返回 null（读完会通知） */
export function modelAsset(path: string): ModelAsset | null {
  if (!path) return null
  const hit = models.get(path) ?? builtinEntry(path)
  if (hit) return hit.asset
  void loadModelAsset(path)
  return null
}

/** 这个模型读失败的原因（没失败 / 还在读返回 null） */
export function modelError(path: string): string | null {
  return models.get(path)?.error ?? null
}

export function loadModelAsset(path: string): Promise<ModelAsset | null> {
  const hit = models.get(path) ?? builtinEntry(path)
  if (hit) return hit.job
  const entry: Entry = { asset: null, error: null, job: Promise.resolve(null) }
  entry.job = readModel(path).then(
    (asset) => {
      entry.asset = asset
      previewLog.info('scene3d', '模型已读入', { 文件: path, 部件: asset.partOrder.length, 贴图: asset.textures.length, 动画: asset.animations })
      bump()
      return asset
    },
    (error: unknown) => {
      entry.error = error instanceof Error ? error.message : String(error)
      previewLog.error('scene3d', '模型没读进来', error, { 文件: path })
      bump()
      return null
    }
  )
  models.set(path, entry)
  return entry.job
}

/** 重新读这个文件（在 Blender 里改了再导出一次） */
export function reloadModelAsset(path: string): Promise<ModelAsset | null> {
  const old = models.get(path)
  models.delete(path)
  if (old?.asset) {
    for (const part of old.asset.parts.values()) part.geometry.dispose()
    for (const texture of old.asset.textures) texture.dispose()
  }
  return loadModelAsset(path)
}

/** 模型自带的第 index 张贴图（模型还没读完返回 null） */
export function embeddedTexture(file: string, index: number): THREE.Texture | null {
  const texture = modelAsset(file)?.textures[index] ?? null
  return texture && !texture.userData?.pending ? texture : null
}

/** 一张图片文件做的贴图（还没读完返回 null；读完通知） */
export function imageTexture(path: string): THREE.Texture | null {
  if (!path) return null
  const hit = images.get(path)
  if (hit) return hit.texture
  void loadImageTexture(path)
  return null
}

export function loadImageTexture(path: string): Promise<THREE.Texture | null> {
  const hit = images.get(path)
  if (hit) return hit.job
  const entry: ImageEntry = { texture: null, error: null, job: Promise.resolve(null) }
  entry.job = new Promise<THREE.Texture | null>((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.decoding = 'async'
    img.onload = () => {
      const texture = new THREE.Texture(img)
      texture.needsUpdate = true
      entry.texture = texture
      bump()
      resolve(texture)
    }
    img.onerror = () => {
      entry.error = '图片读不出来'
      previewLog.warn('scene3d', '纹理图片读不出来', { 文件: path })
      bump()
      resolve(null)
    }
    img.src = mediaUrl(path)
  })
  images.set(path, entry)
  return entry.job
}

/** 场景要用的模型、贴图都读完了没有：没读完返回一个等它们读完的 Promise，都好了返回 null */
export function pendingScene3dFiles(files: { models: string[]; images: string[]; rigs?: string[] }): Promise<void> | null {
  const jobs: Promise<unknown>[] = []
  for (const path of files.models) {
    const hit = models.get(path) ?? builtinEntry(path)
    if (!hit) jobs.push(loadModelAsset(path))
    else if (!hit.asset && !hit.error) jobs.push(hit.job)
  }
  for (const path of files.images) {
    const hit = images.get(path)
    if (!hit) jobs.push(loadImageTexture(path))
    else if (!hit.texture && !hit.error) jobs.push(hit.job)
  }
  // 内置天体的贴图（模型是同步生成的，图是后读的）
  if (files.models.some((path) => path.startsWith('builtin:planet-'))) jobs.push(...builtinTextureJobs)
  for (const path of files.rigs ?? []) {
    const hit = rigs.get(path) ?? builtinRig(path)
    if (!hit) jobs.push(loadRigSource(path))
    else if (!hit.source && !hit.error) jobs.push(hit.job)
  }
  return jobs.length ? Promise.all(jobs).then(() => undefined) : null
}

// ── 骨骼角色（整份读：骨骼、蒙皮网格、动画都留着；渲染时每个角色节点克隆一份，见 rig.ts） ──

export type RigSource = {
  path: string
  /** 读进来的整棵场景（模板，不直接画） */
  root: THREE.Object3D
  clips: THREE.AnimationClip[]
  /** 内置角色（builtin:toon-kid）：部件按名字配颜色 */
  builtin: boolean
}
type RigEntry = { source: RigSource | null; error: string | null; job: Promise<RigSource | null> }
const rigs = new Map<string, RigEntry>()

function builtinRig(path: string): RigEntry | null {
  if (path !== TOON_KID_FILE) return null
  let entry: RigEntry
  try {
    const kid = buildToonKid()
    const source: RigSource = { path, root: kid.root, clips: kid.clips, builtin: true }
    entry = { source, error: null, job: Promise.resolve(source) }
  } catch (error) {
    entry = { source: null, error: error instanceof Error ? error.message : String(error), job: Promise.resolve(null) }
    previewLog.error('scene3d', '内置骨骼角色生成失败', error, { 模型: path })
  }
  rigs.set(path, entry)
  return entry
}

/** 读好了的骨骼角色；还没读就开始读、先返回 null（读完通知重画） */
export function rigSource(path: string): RigSource | null {
  if (!path) return null
  const hit = rigs.get(path) ?? builtinRig(path)
  if (hit) return hit.source
  void loadRigSource(path)
  return null
}

export function rigError(path: string): string | null {
  return rigs.get(path)?.error ?? (path.startsWith('builtin:') && path !== TOON_KID_FILE && path !== XIAOJU_FILE ? '不认识的内置角色' : null)
}

export function loadRigSource(path: string): Promise<RigSource | null> {
  const hit = rigs.get(path) ?? builtinRig(path)
  if (hit) return hit.job
  const entry: RigEntry = { source: null, error: null, job: Promise.resolve(null) }
  entry.job = readRig(path).then(
    (source) => {
      entry.source = source
      let skinned = 0
      source.root.traverse((o) => {
        if ((o as THREE.SkinnedMesh).isSkinnedMesh) skinned += 1
      })
      previewLog.info('scene3d', '骨骼角色已读入', { 文件: path, 蒙皮网格: skinned, 动画: source.clips.map((c) => c.name).slice(0, 20) })
      bump()
      return source
    },
    (error: unknown) => {
      entry.error = error instanceof Error ? error.message : String(error)
      previewLog.error('scene3d', '骨骼角色没读进来', error, { 文件: path })
      bump()
      return null
    }
  )
  rigs.set(path, entry)
  return entry.job
}

let resolveXiaoju: (() => Promise<string | null>) | null = null

export function setXiaojuModelResolver(resolve: () => Promise<string | null>): void {
  resolveXiaoju = resolve
  if (rigs.get(XIAOJU_FILE)?.error) rigs.delete(XIAOJU_FILE)
}

async function readRig(path: string): Promise<RigSource> {
  const xiaoju = path === XIAOJU_FILE
  if (!xiaoju && path.startsWith('builtin:')) throw new Error('不认识的内置角色')
  const file = xiaoju ? await resolveXiaoju?.() : path
  if (!file) throw new Error('缺少随包的小桔模型 xiaoju.glb')
  const format = modelFormatOf(file)
  if (format === 'obj') throw new Error('OBJ 没有骨骼：骨骼角色要用 glb / gltf / fbx（Blender 里带骨架导出）')
  if (!format) throw new Error('不认识的模型格式（骨骼角色支持 glb / gltf / fbx；Blender 工程要先转换）')
  const bytes = await fetchBytes(file)
  const dir = normalizeDir(file)
  if (format === 'fbx') {
    const loader = new FBXLoader(managerFor())
    loader.setResourcePath(dir)
    const root = loader.parse(bytes, dir)
    return { path, root, clips: root.animations ?? [], builtin: false }
  }
  const loader = new GLTFLoader(managerFor())
  loader.setMeshoptDecoder(MeshoptDecoder)
  const head = new TextDecoder().decode(bytes.slice(0, Math.min(bytes.byteLength, 1 << 20)))
  if (head.includes('KHR_draco_mesh_compression')) {
    const draco = await sharedDraco()
    if (draco) loader.setDRACOLoader(draco)
  }
  const gltf = await new Promise<GLTF>((resolve, reject) => loader.parse(bytes, dir, resolve, reject))
  return { path, root: gltf.scene, clips: gltf.animations ?? [], builtin: xiaoju }
}

// ── 读文件 ──

async function fetchBytes(path: string): Promise<ArrayBuffer> {
  const response = await fetch(mediaUrl(path))
  if (!response.ok) {
    throw new Error(response.status === 403 ? '没有权限读这个文件（重新导入一次模型）' : `读不到文件（${response.status}）`)
  }
  return response.arrayBuffer()
}

async function readModel(path: string): Promise<ModelAsset> {
  const format = modelFormatOf(path)
  if (!format) throw new Error('不认识的模型格式（支持 glb / gltf / fbx / obj；Blender 工程要先转换）')
  const bytes = await fetchBytes(path)
  const dir = normalizeDir(path)
  if (format === 'gltf') return readGltf(path, bytes, dir)
  if (format === 'fbx') {
    const loader = new FBXLoader(managerFor())
    loader.setResourcePath(dir)
    const root = loader.parse(bytes, dir)
    return buildAsset(path, format, root, null, root.animations?.length ?? 0)
  }
  const text = new TextDecoder().decode(bytes)
  const loader = new OBJLoader(managerFor())
  const mtl = /^\s*mtllib\s+(.+?)\s*$/m.exec(text)?.[1]
  if (mtl) {
    try {
      const mtlText = new TextDecoder().decode(await fetchBytes(`${dir}${mtl}`))
      const mtlLoader = new MTLLoader(managerFor())
      mtlLoader.setResourcePath(dir)
      const materials = mtlLoader.parse(mtlText, dir)
      materials.preload()
      loader.setMaterials(materials)
    } catch (error) {
      previewLog.warn('scene3d', 'OBJ 的材质文件读不出来，按白模读', { 文件: path, mtl, 原因: String(error) })
    }
  }
  const root = loader.parse(text)
  return buildAsset(path, format, root, null, 0)
}

async function readGltf(path: string, bytes: ArrayBuffer, dir: string): Promise<ModelAsset> {
  const manager = managerFor()
  const loader = new GLTFLoader(manager)
  loader.setMeshoptDecoder(MeshoptDecoder)
  const head = new TextDecoder().decode(bytes.slice(0, Math.min(bytes.byteLength, 1 << 20)))
  if (head.includes('KHR_draco_mesh_compression')) {
    const draco = await sharedDraco()
    if (draco) loader.setDRACOLoader(draco)
  }
  const gltf = await new Promise<GLTF>((resolve, reject) => loader.parse(bytes, dir, resolve, reject))
  // 自带贴图按 glTF 的序号全部读出来（导入时建纹理节点、渲染时按序号取）
  const parser = gltf.parser as GLTFParser
  const count = (parser.json?.textures as unknown[] | undefined)?.length ?? 0
  const textures: THREE.Texture[] = []
  for (let i = 0; i < count; i += 1) {
    try {
      textures.push((await parser.getDependency('texture', i)) as THREE.Texture)
    } catch (error) {
      previewLog.warn('scene3d', 'glTF 里有一张贴图读不出来', { 文件: path, 序号: i, 原因: String(error) })
      textures.push(new THREE.Texture())
    }
  }
  return buildAsset(path, 'gltf', gltf.scene, textures, gltf.animations?.length ?? 0)
}

// ── 拆成部件 ──

const SLOTS: TextureSlot[] = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'alphaMap']
const DEG = 180 / Math.PI

function hexOfColor(color: THREE.Color | undefined, linear: boolean): string {
  if (!color) return '#ffffff'
  const c = color.clone()
  if (linear) c.convertLinearToSRGB()
  const to = (v: number): string => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')
  return `#${to(c.r)}${to(c.g)}${to(c.b)}`
}

function wrapOf(mode: THREE.Wrapping): MaterialMapInfo['wrap'] {
  return mode === THREE.MirroredRepeatWrapping ? 'mirror' : mode === THREE.ClampToEdgeWrapping ? 'clamp' : 'repeat'
}

type MatLike = THREE.Material & {
  color?: THREE.Color
  metalness?: number
  roughness?: number
  shininess?: number
  emissive?: THREE.Color
  emissiveIntensity?: number
  normalScale?: THREE.Vector2
  aoMapIntensity?: number
} & Partial<Record<TextureSlot, THREE.Texture | null>>

function buildAsset(path: string, format: ModelFormat, root: THREE.Object3D, gltfTextures: THREE.Texture[] | null, animations: number): ModelAsset {
  root.updateMatrixWorld(true)
  const parts = new Map<string, ModelPart>()
  const partOrder: string[] = []
  const textures: THREE.Texture[] = gltfTextures ? [...gltfTextures] : []
  // 贴图 → 序号：glTF 按 source 认（带 KHR_texture_transform 的贴图是克隆出来的，source 还是同一个）
  const bySource = new Map<unknown, number>()
  textures.forEach((texture, i) => {
    if (!bySource.has(texture.source)) bySource.set(texture.source, i)
  })
  const indexOf = (texture: THREE.Texture): number => {
    const hit = bySource.get(texture.source)
    if (hit !== undefined) return hit
    textures.push(texture)
    bySource.set(texture.source, textures.length - 1)
    return textures.length - 1
  }
  const linearColors = format !== 'fbx'
  const infos = new Map<string, MaterialInfo>()
  const infoOf = (material: THREE.Material | null, vertexColors: boolean): MaterialInfo => {
    const m = (material ?? {}) as MatLike
    const maps: MaterialInfo['maps'] = {}
    for (const slot of SLOTS) {
      const texture = m[slot]
      if (!texture || !texture.isTexture) continue
      maps[slot] = {
        index: indexOf(texture),
        repeat: [texture.repeat.x, texture.repeat.y],
        offset: [texture.offset.x, texture.offset.y],
        rotation: texture.rotation * DEG,
        channel: texture.channel ?? 0,
        wrap: wrapOf(texture.wrapS)
      }
    }
    const shininess = typeof m.shininess === 'number' ? m.shininess : null
    const alphaMode: MaterialInfo['alphaMode'] = m.transparent ? 'blend' : (m.alphaTest ?? 0) > 0 ? 'mask' : 'opaque'
    return {
      name: material?.name ?? '',
      color: hexOfColor(m.color, linearColors),
      metalness: typeof m.metalness === 'number' ? m.metalness : 0,
      roughness: typeof m.roughness === 'number' ? m.roughness : shininess !== null ? Math.sqrt(2 / (shininess + 2)) : 0.5,
      emissive: hexOfColor(m.emissive ?? new THREE.Color(0, 0, 0), linearColors),
      emissiveIntensity: typeof m.emissiveIntensity === 'number' ? m.emissiveIntensity : 1,
      opacity: typeof m.opacity === 'number' ? m.opacity : 1,
      alphaMode,
      alphaCutoff: alphaMode === 'mask' ? (m.alphaTest ?? 0.5) : 0.5,
      doubleSided: m.side === THREE.DoubleSide,
      vertexColors: vertexColors && Boolean(m.vertexColors),
      normalScale: m.normalScale ? Math.abs(m.normalScale.x) : 1,
      aoIntensity: typeof m.aoMapIntensity === 'number' ? m.aoMapIntensity : 1,
      maps
    }
  }

  const euler = new THREE.Euler()
  const visit = (object: THREE.Object3D, pathId: string): ModelNodeInfo => {
    euler.setFromQuaternion(object.quaternion, 'YXZ')
    const info: ModelNodeInfo = {
      path: pathId,
      name: object.name || '',
      position: [object.position.x, object.position.y, object.position.z],
      rotation: [euler.x * DEG, euler.y * DEG, euler.z * DEG],
      scale: [object.scale.x, object.scale.y, object.scale.z],
      parts: [],
      light: null,
      camera: null,
      children: []
    }
    const mesh = object as THREE.Mesh
    if (mesh.isMesh && mesh.geometry) {
      const geometry = mesh.geometry as THREE.BufferGeometry
      const vertexColors = Boolean(geometry.getAttribute('color'))
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      const label = object.name || (geometry.name ?? '') || `部件 ${partOrder.length + 1}`
      if (Array.isArray(mesh.material) && geometry.groups.length > 1) {
        // 一个物体几种材质：按材质分组各出一块（共用顶点，只画自己那一段）
        geometry.groups.forEach((group, g) => {
          const sub = new THREE.BufferGeometry()
          sub.setIndex(geometry.getIndex())
          for (const [name, attr] of Object.entries(geometry.attributes)) sub.setAttribute(name, attr)
          sub.setDrawRange(group.start, group.count)
          const material = materials[group.materialIndex ?? 0] ?? null
          const id = `${pathId}#${g}`
          parts.set(id, { id, name: `${label} · ${material?.name || `材质 ${g + 1}`}`, geometry: sub, material })
          infos.set(id, infoOf(material, vertexColors))
          partOrder.push(id)
          info.parts.push(id)
        })
      } else {
        const material = materials[0] ?? null
        parts.set(pathId, { id: pathId, name: label, geometry, material })
        infos.set(pathId, infoOf(material, vertexColors))
        partOrder.push(pathId)
        info.parts.push(pathId)
      }
    }
    const light = object as THREE.Light
    if (light.isLight) {
      const spot = object as THREE.SpotLight
      const point = object as THREE.PointLight
      const kind: LightKind = (object as THREE.DirectionalLight).isDirectionalLight
        ? 'sun'
        : spot.isSpotLight
          ? 'spot'
          : (object as THREE.RectAreaLight).isRectAreaLight
            ? 'area'
            : (object as THREE.HemisphereLight).isHemisphereLight
              ? 'hemisphere'
              : (object as THREE.AmbientLight).isAmbientLight
                ? 'ambient'
                : 'point'
      info.light = {
        kind,
        color: hexOfColor(light.color, linearColors),
        intensity: light.intensity,
        range: point.distance ?? 0,
        angle: spot.isSpotLight ? spot.angle * 2 * DEG : 45,
        blend: spot.isSpotLight ? spot.penumbra : 0.15,
        castShadow: light.castShadow
      }
    }
    const camera = object as THREE.PerspectiveCamera
    if (camera.isPerspectiveCamera) info.camera = { fov: camera.fov }
    object.children.forEach((child, i) => {
      // 聚光灯 / 太阳光的目标点是加载器加的辅助物体，不算
      if (light.isLight && child === (object as THREE.SpotLight).target) return
      info.children.push(visit(child, `${pathId}/${i}`))
    })
    return info
  }
  const nodes = root.children.map((child, i) => visit(child, String(i)))
  const box = new THREE.Box3()
  root.traverse((object) => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh || !mesh.geometry) return
    mesh.geometry.computeBoundingBox()
    const local = mesh.geometry.boundingBox
    if (local) box.union(local.clone().applyMatrix4(mesh.matrixWorld))
  })
  if (box.isEmpty()) box.set(new THREE.Vector3(-0.5, -0.5, -0.5), new THREE.Vector3(0.5, 0.5, 0.5))
  const byPath = new Map<string, THREE.Object3D>()
  const index = (object: THREE.Object3D, pathId: string): void => {
    byPath.set(pathId, object)
    object.children.forEach((child, i) => index(child, `${pathId}/${i}`))
  }
  root.children.forEach((child, i) => index(child, String(i)))
  return {
    path,
    format,
    parts,
    partOrder,
    nodes,
    textures,
    bounds: { min: [box.min.x, box.min.y, box.min.z], max: [box.max.x, box.max.y, box.max.z] },
    animations,
    materialOf: (partId) => infos.get(partId) ?? null,
    cameraPose: (pathId) => {
      const object = byPath.get(pathId)
      if (!object) return null
      const position = new THREE.Vector3()
      const quaternion = new THREE.Quaternion()
      object.matrixWorld.decompose(position, quaternion, new THREE.Vector3())
      const e = new THREE.Euler().setFromQuaternion(quaternion, 'YXZ')
      return { position: [position.x, position.y, position.z], rotation: [e.x * DEG, e.y * DEG, e.z * DEG] }
    }
  }
}

/** 部件：编号对不上（文件改过）时退回文件里第一块 */
export function modelPart(asset: ModelAsset, partId: string): ModelPart | null {
  return asset.parts.get(partId) ?? (asset.partOrder[0] ? (asset.parts.get(asset.partOrder[0]) ?? null) : null)
}
