/**
 * 3D合成里受光的那部分：模型的材质、灯光、环境光照、雾、太阳光和投影（成片的渲染器和 3D 视口共用）。
 *
 * 卡片（平面上的图）照旧不受光、颜色直通（见 render.ts）；模型用 three.js 的 PBR 材质（MeshStandardMaterial），
 * 另外注进去几件事，好和卡片放在同一个场景里：
 * - 深度：和卡片同一套「沿视线距离取对数」的深度（gl_FragDepth），模型和卡片之间前后遮挡才对；
 * - 颜色：渲染器整体是线性输出、不做色调映射（卡片要直通），所以模型自己在着色器最后做 雾 → 曝光 → 色调映射 → sRGB 编码；
 *   贴图按 sRGB 解码（显卡做），材质颜色在这里换成线性（色彩管理是关着的）。
 * - 半透明的模型输出预乘 alpha（和卡片、画布一样）。
 *
 * 单位：场景里 1 毫米 = 1 像素；点光、聚光的强度按 three.js 的物理单位（坎德拉，按米衰减）给，渲染时乘 10⁶ 换成毫米；
 * 灯所在的组缩放过（导入的模型整体缩小了）时，强度再按缩放的平方补回来，整组看起来亮度不变。
 */
import * as THREE from 'three'
import { AtlasScene } from './atlas'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js'
import type { AtmosphereDesc, LightDesc, LightKind, ModelDesc, SceneDesc, StudioDesc, TextureDesc, TextureSlot } from './evaluate'
import { embeddedTexture, imageTexture, modelAsset, modelPart } from './models'
import { drawReactionInk, type ReactionInk } from './reactionBall'
import { drawBallEye } from './glassesBall'
import { S3D_TONE_GLSL, SkyRig, linearColor, makeToneUniforms, setToneUniforms, type ToneUniforms } from './sky'
import { createRigInstance, disposeRigInstance, syncRigInstance, type RigInstance } from './rig'
import {
  TOON_DEFAULTS,
  activeToon,
  ensureOutlineNormal,
  isPlainColor,
  makeOutlineMaterial,
  makeToonMaterial,
  syncOutlineMaterial,
  syncToonMaterial,
  toonAutoColor,
  type ToonMaterial
} from './toon'

const DEG = Math.PI / 180
/** 和 render.ts 的 DEPTH_FAR 一样（卡片和模型的深度要是同一把尺子） */
const DEPTH_FAR = 1e7
/** 点光 / 聚光：物理单位按米衰减，场景是毫米 */
const MM2 = 1e6

export type LitUniforms = ToneUniforms & {
  /** x = 地面处的雾密度（每毫米），y = 雾随高度变稀的快慢（每毫米），z = 开（1）/ 关（0） */
  s3dFog: THREE.IUniform<THREE.Vector4>
  s3dFogColor: THREE.IUniform<THREE.Color>
}

export function makeLitUniforms(): LitUniforms {
  return { ...makeToneUniforms(), s3dFog: { value: new THREE.Vector4(0, 0, 0, 0) }, s3dFogColor: { value: new THREE.Color(0.6, 0.65, 0.72) } }
}

const LIT_VERT_HEAD = /* glsl */ `
varying float vS3dViewZ;
varying vec3 vS3dWorld;`

const LIT_VERT_BODY = /* glsl */ `
vS3dViewZ = -mvPosition.z;
vS3dWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`

const LIT_FRAG_HEAD = /* glsl */ `
varying float vS3dViewZ;
varying vec3 vS3dWorld;
uniform vec4 s3dFog;
uniform vec3 s3dFogColor;
${S3D_TONE_GLSL}
vec3 s3dFogApply(vec3 c) {
  if (s3dFog.z < 0.5) return c;
  vec3 ray = vS3dWorld - cameraPosition;
  float dist = length(ray);
  float rd = ray.y / max(dist, 1e-3);
  float a = s3dFog.x;
  float b = max(s3dFog.y, 1e-9);
  float base = a * exp(-cameraPosition.y * b);
  float amount = abs(rd * b * dist) < 1e-4 ? base * dist : base * (1.0 - exp(-dist * rd * b)) / (rd * b);
  return mix(c, s3dFogColor, clamp(1.0 - exp(-max(amount, 0.0)), 0.0, 1.0));
}
float s3dDepth(float z) { return clamp(log2(1.0 + max(z, 0.0)) * ${(1 / Math.log2(1 + DEPTH_FAR)).toPrecision(9)}, 0.0, 1.0); }`

/** 给 three 自带的 PBR 材质注进深度、雾、色调映射、sRGB 编码（见文件头） */
function injectLit(material: THREE.Material, uniforms: LitUniforms): void {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${LIT_VERT_HEAD}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${LIT_VERT_BODY}`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${LIT_FRAG_HEAD}`)
      .replace(
        '#include <colorspace_fragment>',
        '#include <colorspace_fragment>\ngl_FragColor.rgb = s3dDisplay(s3dFogApply(gl_FragColor.rgb));'
      )
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragDepth = s3dDepth(vS3dViewZ);')
  }
  material.customProgramCacheKey = () => 's3d-lit-v1'
  material.toneMapped = false
}

// ── 模型 ──

type SlotTexture = { sig: string; texture: THREE.Texture; base: unknown; size?: string }

export type ModelView = {
  kind: 'model'
  /** 摆放（位置 / 旋转 / 缩放）；网格挂在下面 */
  group: THREE.Group
  mesh: THREE.Mesh
  material: THREE.MeshStandardMaterial
  textures: Partial<Record<TextureSlot, SlotTexture>>
  /** 材质里哪些开关变了要重编着色器 */
  programSig: string
  nodeId: string
  seq: number
  /** 卡通渲染（三渲二）：卡通材质、描边壳（挂在 mesh 下面）；没用到时是 null */
  toon: ToonMaterial | null
  outline: THREE.Mesh | null
  /** 骨骼角色（rig 节点）：网格挂在 group 下面，mesh 变成看不见的包围盒（点选、排序用） */
  rig: RigInstance | null
  atlas?: AtlasScene
  hidden: THREE.MeshBasicMaterial | null
  proxy: THREE.BufferGeometry | null
  /** 注进 PBR 材质的那套 uniform（骨骼角色的 PBR 材质用同一套） */
  readonly litUniforms?: LitUniforms
  /** mesh 之外也要排先后、景深分层的网格（描边、角色的各块） */
  extra: THREE.Object3D[]
}

const EMPTY_GEOMETRY = new THREE.BufferGeometry()
const litOf = new WeakMap<THREE.Material, LitUniforms>()
const COLOR_SLOTS = new Set<TextureSlot>(['map', 'emissiveMap'])
/**
 * 模型文件的一个单位 = 多少毫米：文件里的单位当米（glTF 就是米）。几何体是模型缓存里共用的、保持文件的单位，
 * 换算放在网格自己的缩放上（节点的位置、旋转、缩放在外面那层 group 上，导入时已经按毫米写好）
 */
export const MODEL_UNIT_MM = 1000

export function makeModelView(uniforms: LitUniforms): ModelView {
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0 })
  injectLit(material, uniforms)
  litOf.set(material, uniforms)
  const mesh = new THREE.Mesh(EMPTY_GEOMETRY, material)
  mesh.scale.setScalar(MODEL_UNIT_MM)
  mesh.frustumCulled = false
  const group = new THREE.Group()
  group.rotation.order = 'YXZ'
  group.add(mesh)
  return { kind: 'model', group, mesh, material, textures: {}, programSig: '', nodeId: '', seq: 0, toon: null, outline: null, rig: null, hidden: null, proxy: null, extra: [], litUniforms: uniforms }
}

/** 位置 / 旋转（度，YXZ）/ 等比缩放 × 按轴缩放 */
export function setModelTransform(object: THREE.Object3D, t: { position: [number, number, number]; rotation: [number, number, number]; scale: number; scale3?: [number, number, number] }): void {
  object.position.set(t.position[0], t.position[1], t.position[2])
  object.rotation.set(t.rotation[0] * DEG, t.rotation[1] * DEG, t.rotation[2] * DEG, 'YXZ')
  const s = t.scale3 ?? [1, 1, 1]
  object.scale.set(Math.max(1e-4, t.scale * s[0]), Math.max(1e-4, t.scale * s[1]), Math.max(1e-4, t.scale * s[2]))
}

function wrapping(mode: TextureDesc['wrap']): THREE.Wrapping {
  return mode === 'mirror' ? THREE.MirroredRepeatWrapping : mode === 'clamp' ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping
}

function paintedFace(s: TextureDesc['source']): s is ReactionInk | Extract<TextureDesc['source'], { kind: 'characterEye' }> {
  return s.kind === 'characterEye' || s.kind === 'reactionEye' || s.kind === 'reactionMouth'
}

/** 这一块贴图的底图。角色五官复用自己的画布。 */
function baseOf(desc: TextureDesc, images: Map<string, HTMLCanvasElement>, old?: SlotTexture): THREE.Texture | HTMLCanvasElement | null {
  const source = desc.source
  if (paintedFace(source)) {
    // 画布跟随这个五官的材质，不能在不同角色、输出和视口之间串用。
    return old?.base instanceof HTMLCanvasElement && old.sig.startsWith('eye:') ? old.base : document.createElement('canvas')
  }
  if (source.kind === 'embedded') return embeddedTexture(source.file, source.index)
  if (source.kind === 'file') return imageTexture(source.path)
  const canvas = images.get(source.image.nodeId)
  return canvas && canvas.width && canvas.height ? canvas : null
}

function syncSlot(view: ModelView, slot: TextureSlot, desc: TextureDesc | undefined, images: Map<string, HTMLCanvasElement>, flipDefault: boolean, upload: boolean): THREE.Texture | null {
  const old = view.textures[slot]
  const base = desc ? baseOf(desc, images, old) : null
  if (!desc || !base) {
    if (old) {
      old.texture.dispose()
      delete view.textures[slot]
    }
    return null
  }
  const canvas = base instanceof HTMLCanvasElement
  const embedded = desc.source.kind === 'embedded'
  const flipY = desc.flipY === 'on' ? true : desc.flipY === 'off' ? false : embedded ? (base as THREE.Texture).flipY : flipDefault
  const sig = paintedFace(desc.source) ? 'eye:' + JSON.stringify(desc.source)
    : [desc.wrap, desc.repeat.join(','), desc.offset.join(','), desc.rotation, flipY ? 1 : 0, desc.pixelated ? 1 : 0, desc.channel, canvas ? `${(base as HTMLCanvasElement).width}x${(base as HTMLCanvasElement).height}` : ''].join('|')
  let entry = old
  // 画布换了尺寸（视口缩放、导出和预览分辨率不同）：WebGL2 的纹理存储是按第一次上传的尺寸分配的，
  // 只置 needsUpdate 会把新画面塞进旧尺寸里（只看得到左上角一块），要重新建一张纹理
  const size = canvas ? `${(base as HTMLCanvasElement).width}x${(base as HTMLCanvasElement).height}` : ''
  if (!entry || entry.base !== base || (canvas && !paintedFace(desc.source) && entry.size !== size)) {
    old?.texture.dispose()
    const texture = canvas ? new THREE.Texture(base as HTMLCanvasElement) : (base as THREE.Texture).clone()
    entry = { sig: '', texture, base, size }
    view.textures[slot] = entry
  }
  const texture = entry.texture
  if (entry.sig !== sig) {
    if (desc.source.kind === 'characterEye') drawBallEye(base as HTMLCanvasElement, desc.source)
    else if (paintedFace(desc.source)) drawReactionInk(base as HTMLCanvasElement, desc.source)
    texture.wrapS = wrapping(desc.wrap)
    texture.wrapT = wrapping(desc.wrap)
    texture.repeat.set(desc.repeat[0], desc.repeat[1])
    texture.offset.set(desc.offset[0], desc.offset[1])
    texture.rotation = desc.rotation * DEG
    texture.flipY = flipY
    texture.channel = desc.channel
    texture.magFilter = desc.pixelated ? THREE.NearestFilter : THREE.LinearFilter
    texture.minFilter = desc.pixelated ? THREE.NearestFilter : THREE.LinearMipmapLinearFilter
    texture.anisotropy = 8
    texture.colorSpace = COLOR_SLOTS.has(slot) ? THREE.SRGBColorSpace : THREE.NoColorSpace
    texture.needsUpdate = true
    entry.sig = sig
  } else if (canvas && upload && !paintedFace(desc.source)) {
    // 节点图里的画（视频素材、动态文字）每帧都换
    texture.needsUpdate = true
  }
  return texture
}

const SLOTS: TextureSlot[] = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'alphaMap']

/**
 * 把一块模型的描述同步到它的网格上：几何体（文件读好了才有）、摆放、材质参数、贴图。
 * upload = 节点图里的画这一帧换新了（视频纹理要重新上传）
 */
export function syncModelView(view: ModelView, desc: ModelDesc, images: Map<string, HTMLCanvasElement>, upload: boolean): boolean {
  view.nodeId = desc.nodeId
  view.seq = desc.seq
  view.mesh.userData.nodeId = desc.nodeId
  if (desc.atlas) {
    if (!view.atlas) {
      if (view.rig) dropRig(view)
      view.atlas = new AtlasScene(view.mesh)
      view.group.add(view.atlas.root)
    }
    setModelTransform(view.group,desc)
    view.atlas.update(desc.atlas)
    return true
  }
  if (view.atlas) {
    view.atlas.dispose()
    view.atlas = undefined
    view.mesh.material = view.material
    view.mesh.rotation.set(0,0,0)
    view.mesh.scale.setScalar(MODEL_UNIT_MM)
  }
  const toonCfg = activeToon()
  const shading = desc.material.shading ?? 'auto'
  const toonOn = shading === 'toon' || (shading !== 'standard' && Boolean(toonCfg?.on))
  if (desc.rig) return syncRigView(view, desc, toonOn)
  if (view.rig) dropRig(view)
  const asset = modelAsset(desc.file)
  const part = asset ? modelPart(asset, desc.part) : null
  const geometry = part?.geometry ?? EMPTY_GEOMETRY
  if (view.mesh.geometry !== geometry) view.mesh.geometry = geometry
  view.mesh.visible = Boolean(part)
  setModelTransform(view.group, desc)
  const m = desc.material
  const material = view.material
  linearColor(m.color, material.color)
  material.metalness = m.metalness
  material.roughness = m.roughness
  linearColor(m.emissive, material.emissive)
  material.emissiveIntensity = m.emissiveIntensity * (m.maps.emissiveMap?.strength ?? 1)
  material.opacity = m.opacity
  const blend = m.alphaMode === 'blend' || m.opacity < 0.999
  material.transparent = blend
  material.premultipliedAlpha = blend
  material.depthWrite = !blend
  material.alphaTest = m.alphaMode === 'mask' ? Math.max(0.001, m.alphaCutoff) : 0
  material.side = m.doubleSided ? THREE.DoubleSide : THREE.FrontSide
  material.flatShading = m.flatShading
  material.wireframe = m.wireframe
  material.vertexColors = m.vertexColors && Boolean(geometry.getAttribute('color'))
  material.normalScale.set(m.normalScale, m.normalScale)
  material.aoMapIntensity = m.aoIntensity
  const flipDefault = asset ? asset.format !== 'gltf' : false
  const maps: Partial<Record<TextureSlot, THREE.Texture | null>> = {}
  for (const slot of SLOTS) maps[slot] = syncSlot(view, slot, m.maps[slot], images, flipDefault, upload)
  material.map = maps.map ?? null
  material.normalMap = maps.normalMap ?? null
  material.roughnessMap = maps.roughnessMap ?? null
  material.metalnessMap = maps.metalnessMap ?? null
  material.emissiveMap = maps.emissiveMap ?? null
  material.aoMap = maps.aoMap ?? null
  material.alphaMap = maps.alphaMap ?? null
  const programSig = [
    ...SLOTS.map((slot) => (maps[slot] ? `${slot}:${maps[slot]?.channel ?? 0}` : '')),
    material.vertexColors ? 'vc' : '',
    material.flatShading ? 'flat' : '',
    material.alphaTest > 0 ? 'mask' : '',
    blend ? 'blend' : '',
    material.side
  ].join('|')
  if (programSig !== view.programSig) {
    view.programSig = programSig
    material.needsUpdate = true
  }
  view.mesh.castShadow = desc.castShadow
  view.mesh.receiveShadow = desc.receiveShadow
  syncToonLook(view, desc, toonOn, part?.name ?? desc.part, maps.map ?? null, geometry)
  return Boolean(part)
}

const scratchHash = (s: string): number => {
  let h = 7
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

/** 几何体薄到看不出厚度（地面、纸片）：不描边（反面壳会和正面抢深度，满屏黑点） */
function isFlat(geometry: THREE.BufferGeometry): boolean {
  if (!geometry.boundingBox) geometry.computeBoundingBox()
  const b = geometry.boundingBox
  if (!b || b.isEmpty()) return true
  const x = b.max.x - b.min.x
  const y = b.max.y - b.min.y
  const z = b.max.z - b.min.z
  return Math.min(x, y, z) < Math.max(x, y, z) * 0.001
}

/** 卡通渲染：换成卡通材质（平涂两档明暗）、白模自动上色、外面一圈描边；不是卡通就换回 PBR 材质 */
function syncToonLook(view: ModelView, desc: ModelDesc, toonOn: boolean, partName: string, map: THREE.Texture | null, geometry: THREE.BufferGeometry): void {
  const m = desc.material
  const material = view.material
  if (!toonOn) {
    if (view.mesh.material !== material) view.mesh.material = material
    if (view.outline) view.outline.visible = false
    view.extra = []
    return
  }
  const s = activeToon()
  view.toon ??= makeToonMaterial()
  const autoOn = m.autoColor === 'on' || (m.autoColor !== 'off' && (s?.autoColor ?? TOON_DEFAULTS.autoColor))
  let color = m.color
  if (autoOn && !map && !material.vertexColors && isPlainColor(color)) color = toonAutoColor(partName, scratchHash(`${desc.file}#${desc.part}`), s?.palette ?? 'warm')
  syncToonMaterial(
    view.toon,
    {
      color,
      map,
      vertexColors: material.vertexColors,
      opacity: m.opacity,
      alphaTest: material.alphaTest,
      blend: material.transparent,
      doubleSided: m.doubleSided,
      flat: m.flatShading,
      shade: s?.shade ?? TOON_DEFAULTS.shade / 100,
      shadeColor: s?.shadeColor ?? TOON_DEFAULTS.shadeColor,
      edge: s?.edge ?? TOON_DEFAULTS.edge,
      soft: s?.soft ?? TOON_DEFAULTS.soft,
      shadows: s?.shadows ?? TOON_DEFAULTS.shadows
    },
    linearColor
  )
  if (view.mesh.material !== view.toon) view.mesh.material = view.toon
  const width = (m.outline ?? -1) >= 0 ? (m.outline as number) : (s?.outline ?? TOON_DEFAULTS.outline)
  const ink = m.outlineColor || s?.outlineColor || TOON_DEFAULTS.outlineColor
  const wants = width > 0 && !material.transparent && !m.wireframe && !m.doubleSided && geometry !== EMPTY_GEOMETRY && !isFlat(geometry) && ensureOutlineNormal(geometry)
  if (wants) {
    if (!view.outline) {
      view.outline = new THREE.Mesh(geometry, makeOutlineMaterial())
      view.outline.frustumCulled = false
      view.outline.raycast = () => undefined
      view.mesh.add(view.outline)
    }
    if (view.outline.geometry !== geometry) view.outline.geometry = geometry
    syncOutlineMaterial(view.outline.material as THREE.ShaderMaterial, width, ink, m.opacity, linearColor)
    view.outline.visible = view.mesh.visible
    view.extra = [view.outline]
  } else {
    if (view.outline) view.outline.visible = false
    view.extra = []
  }
}

/** 骨骼角色：模型节点的网格变成看不见的包围盒，角色本身（克隆的骨骼 + 蒙皮网格）挂在 group 下面 */
function syncRigView(view: ModelView, desc: ModelDesc, toonOn: boolean): boolean {
  if (view.rig && view.rig.path !== desc.file) dropRig(view)
  if (!view.rig) {
    const inst = createRigInstance(desc.file, () => {
      const std = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, metalness: 0 })
      injectLit(std, view.litUniforms ?? litOf.get(view.material) ?? makeLitUniforms())
      return std
    })
    if (inst) {
      view.rig = inst
      inst.holder.scale.setScalar(MODEL_UNIT_MM)
      view.group.add(inst.holder)
      const size = inst.bounds.getSize(new THREE.Vector3())
      const center = inst.bounds.getCenter(new THREE.Vector3())
      view.proxy?.dispose()
      view.proxy = new THREE.BoxGeometry(Math.max(0.01, size.x), Math.max(0.01, size.y), Math.max(0.01, size.z)).translate(center.x, center.y, center.z)
      view.proxy.computeBoundingBox()
      view.proxy.computeBoundingSphere()
    }
  }
  setModelTransform(view.group, desc)
  view.hidden ??= new THREE.MeshBasicMaterial({ visible: false })
  view.mesh.material = view.hidden
  if (view.outline) view.outline.visible = false
  const inst = view.rig
  if (!inst) {
    view.mesh.geometry = EMPTY_GEOMETRY
    view.mesh.visible = false
    view.extra = []
    return false
  }
  if (view.proxy && view.mesh.geometry !== view.proxy) view.mesh.geometry = view.proxy
  view.mesh.visible = true
  // 包围盒不投影（材质看不见、画投影时也跳过），但 castShadow 留着：太阳光按「场景里有没有投影的东西」决定开不开投影
  view.mesh.castShadow = desc.castShadow
  view.mesh.receiveShadow = false
  const m = desc.material
  syncRigInstance(
    inst,
    desc,
    {
      toon: toonOn,
      settings: activeToon(),
      outline: m.outline ?? -1,
      outlineColor: m.outlineColor ?? '',
      autoColor: m.autoColor ?? 'auto',
      flat: m.flatShading,
      castShadow: desc.castShadow,
      receiveShadow: desc.receiveShadow
    },
    linearColor
  )
  view.extra = inst.objects
  return true
}

function dropRig(view: ModelView): void {
  if (!view.rig) return
  disposeRigInstance(view.rig)
  view.rig = null
  view.proxy?.dispose()
  view.proxy = null
  view.mesh.material = view.material
}

export function disposeModelView(view: ModelView): void {
  view.atlas?.dispose()
  view.group.removeFromParent()
  for (const entry of Object.values(view.textures)) entry?.texture.dispose()
  view.textures = {}
  view.material.dispose()
  view.toon?.dispose()
  if (view.outline) (view.outline.material as THREE.Material).dispose()
  dropRig(view)
  view.hidden?.dispose()
  // 几何体归模型缓存（几个节点、两个渲染器共用），不在这里放
}

// ── 灯光 ──

export type LightView = {
  kind: 'light'
  /** 摆放（在场景树里，跟着父级走） */
  group: THREE.Group
  light: THREE.Light
  lightKind: LightKind
  /** 太阳光不挂在场景树里（照射方向由 group 定，位置按场景范围现摆），挂在场景最外层 */
  root: boolean
  desc: LightDesc | null
  nodeId: string
}

let rectAreaReady = false

function makeLight(kind: LightKind): THREE.Light {
  switch (kind) {
    case 'spot': {
      const light = new THREE.SpotLight(0xffffff, 1, 0, Math.PI / 8, 0.15, 2)
      light.add(light.target)
      light.target.position.set(0, 0, -1)
      return light
    }
    case 'sun': {
      const light = new THREE.DirectionalLight(0xffffff, 1)
      return light
    }
    case 'area': {
      if (!rectAreaReady) {
        RectAreaLightUniformsLib.init()
        rectAreaReady = true
      }
      return new THREE.RectAreaLight(0xffffff, 1, 1000, 1000)
    }
    case 'ambient':
      return new THREE.AmbientLight(0xffffff, 0.4)
    case 'hemisphere':
      return new THREE.HemisphereLight(0xffffff, 0x444444, 1)
    default:
      return new THREE.PointLight(0xffffff, 1, 0, 2)
  }
}

export function makeLightView(kind: LightKind): LightView {
  const group = new THREE.Group()
  group.rotation.order = 'YXZ'
  const light = makeLight(kind)
  const root = kind === 'sun'
  if (!root) group.add(light)
  return { kind: 'light', group, light, lightKind: kind, root, desc: null, nodeId: '' }
}

export function syncLightView(view: LightView, desc: LightDesc): void {
  view.desc = desc
  view.nodeId = desc.nodeId
  setModelTransform(view.group, desc)
  const light = view.light
  linearColor(desc.color, light.color)
  if ((light as THREE.HemisphereLight).isHemisphereLight) linearColor(desc.groundColor, (light as THREE.HemisphereLight).groundColor)
  if ((light as THREE.RectAreaLight).isRectAreaLight) {
    const area = light as THREE.RectAreaLight
    area.width = desc.width
    area.height = desc.height
  }
  if ((light as THREE.SpotLight).isSpotLight) {
    const spot = light as THREE.SpotLight
    spot.angle = Math.min(Math.PI / 2 - 1e-3, (desc.angle / 2) * DEG)
    spot.penumbra = desc.blend
  }
  const shadow = shadowOf(light)
  light.castShadow = desc.castShadow && Boolean(shadow)
  if (shadow) {
    shadow.radius = desc.shadowSoftness
    shadow.bias = -0.0004
    shadow.normalBias = 1.5
    if (shadow.mapSize.x !== 2048 && (light as THREE.DirectionalLight).isDirectionalLight) shadow.mapSize.set(2048, 2048)
  }
}

/** 能投影的灯（点光、聚光、平行光）的投影设置；环境光、半球光、面光没有 */
function shadowOf(light: THREE.Light): THREE.LightShadow | null {
  return (light as unknown as { shadow?: THREE.LightShadow }).shadow ?? null
}

export function disposeLightView(view: LightView): void {
  view.group.removeFromParent()
  view.light.removeFromParent()
  shadowOf(view.light)?.map?.dispose()
  view.light.dispose()
}

// ── 白色影棚的地面：只画投影（和底色融成一片） ──

/*
 * 影棚地面单独一遍画（在底色之后、场景之前），放在自己的小场景里：地面永远在地面以上的东西后面
 * （摄像机在地面上方时，地面以上两点的连线不会穿过地面），所以不用测深度，景深那条路也能当底先画。
 * 地面只读主光的投影贴图：先把主场景用一个不出颜色的材质过一遍（three 在这一遍里画好投影贴图），再画地面。
 */

const FLOOR_VERT = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`

/**
 * 主光投影贴图上按 Vogel 圆盘取点求平均（每个像素转一个角度，没有颗粒），贴地处更实：
 * 在中等半径上分别数「有没有挡光的」和「有没有离地 uHigh 毫米以上挡光的」，挡光的东西多半贴着地（桌腿、椅子轮）就用小半径（实），
 * 多半在高处（桌面、坐着的角色）就用大半径（虚）—— 和真实的面光源投影一样，越贴地越清楚
 */
const FLOOR_FRAG = /* glsl */ `
precision highp sampler2DShadow;
uniform sampler2DShadow uMap;
uniform mat4 uMatrix;
uniform vec2 uMapSize;
uniform float uRadius;
uniform float uBias;
uniform float uDepthPerMm;
uniform float uHigh;
uniform float uHard;
uniform vec3 uColor;
uniform float uOpacity;
uniform float uOn;
varying vec3 vWorld;
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
vec2 vogel(int i, int n, float phi) {
  float fi = float(i);
  float rr = sqrt((fi + 0.5) / float(n));
  float th = fi * 2.39996323 + phi;
  return vec2(cos(th), sin(th)) * rr;
}
void main() {
  float lit = 1.0;
  if (uOn > 0.5) {
    vec4 sc = uMatrix * vec4(vWorld, 1.0);
    sc.xyz /= sc.w;
    sc.z += uBias;
    if (sc.x >= 0.0 && sc.x <= 1.0 && sc.y >= 0.0 && sc.y <= 1.0 && sc.z <= 1.0) {
      float px = 1.0 / uMapSize.x;
      float phi = ign(gl_FragCoord.xy) * 6.28318530718;
      float rL = uRadius * px;
      float rS = max(1.0, uRadius * 0.16) * px;
      float rM = uRadius * 0.55 * px;
      float soft = 0.0;
      for (int i = 0; i < 20; i++) soft += texture(uMap, vec3(sc.xy + vogel(i, 20, phi) * rL, sc.z));
      soft /= 20.0;
      float sharp = 0.0;
      for (int i = 0; i < 10; i++) sharp += texture(uMap, vec3(sc.xy + vogel(i, 10, phi + 1.3) * rS, sc.z));
      sharp /= 10.0;
      // 挡光的东西多高：中等半径里「任何挡光」和「离地 uHigh 以上挡光」各数一遍
      float any = 0.0;
      float high = 0.0;
      float zHigh = sc.z - uHigh * uDepthPerMm;
      for (int i = 0; i < 10; i++) {
        vec2 uv = sc.xy + vogel(i, 10, phi + 2.6) * rM;
        any += 1.0 - texture(uMap, vec3(uv, sc.z));
        high += 1.0 - texture(uMap, vec3(uv, zHigh));
      }
      float up = any > 0.05 ? clamp(high / any, 0.0, 1.0) : 1.0;
      lit = mix(soft, mix(sharp, soft, up), uHard);
    }
  }
  float a = (1.0 - lit) * uOpacity;
  gl_FragColor = vec4(uColor * a, a);
}`

/** #rrggbb → 画面上的颜色值（不换线性：底色和投影直接写进输出，和卡片一样直通） */
function displayColor(hex: string, target: THREE.Color): THREE.Color {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  const n = m ? Number.parseInt(m[1] as string, 16) : 0xffffff
  return target.setRGB(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, THREE.LinearSRGBColorSpace)
}

// ── 每个场景一套：环境光照、太阳光、雾、天空 ──

const scratchBox = new THREE.Box3()
const scratchSphere = new THREE.Sphere()
const scratchV = new THREE.Vector3()
const scratchQ = new THREE.Quaternion()
const scratchS = new THREE.Vector3()

/** 雾的颜色（没指定时按天空大致算：白天偏蓝灰、黄昏偏暖、夜里很暗） */
function autoFogColor(atmosphere: AtmosphereDesc, target: THREE.Color): THREE.Color {
  const y = atmosphere.sun.direction[1]
  const day = new THREE.Color(0.55, 0.62, 0.72)
  const dusk = new THREE.Color(0.62, 0.45, 0.38)
  const night = new THREE.Color(0.012, 0.015, 0.025)
  target.copy(dusk).lerp(day, Math.min(1, Math.max(0, y * 3)))
  target.lerp(night, Math.min(1, Math.max(0, -y * 6)))
  return target.multiplyScalar(atmosphere.brightness)
}

/**
 * 一个 three 场景（成片的一个渲染3D、或者 3D 视口）里的受光部分：每帧在对象都摆好、世界矩阵更新过之后调 update。
 */
export class LitRig {
  readonly uniforms = makeLitUniforms()
  readonly sky: SkyRig
  private readonly sun = new THREE.DirectionalLight(0xffffff, 0)
  /** 卡通渲染的投影：强度 0（不照亮 PBR 模型），只出阴影贴图给卡通材质用，方向 = 卡通主光 */
  private readonly toonSun = new THREE.DirectionalLight(0xffffff, 0)
  private roomEnv: THREE.WebGLRenderTarget | null = null
  private pmrem: THREE.PMREMGenerator | null = null
  /** 白色影棚（studio 节点）：主光、只画投影的地面、底色 */
  private readonly studioKey = new THREE.DirectionalLight(0xffffff, 0)
  private readonly floor: THREE.Mesh
  private readonly floorMaterial: THREE.ShaderMaterial
  private studioDesc: StudioDesc | null = null
  private readonly backdropColor = new THREE.Color(1, 1, 1)
  /** 影棚地面自己的小场景（不在主场景里：视口点选、景深分层都碰不到它） */
  private readonly floorScene = new THREE.Scene()
  /** 「只画投影贴图」那一遍用的材质：不出颜色、不写深度 */
  private readonly shadowOnly = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false })
  /** 卡片要不要也蒙上雾（天气大气里打开「雾也盖住平面」）：x = 每毫米的密度，颜色是屏幕上的颜色 */
  readonly cardFog = { density: 0, color: new THREE.Color(0, 0, 0) }

  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly scene: THREE.Scene) {
    this.sky = new SkyRig(renderer, this.uniforms)
    this.sun.visible = false
    this.sun.shadow.mapSize.set(2048, 2048)
    scene.add(this.sun)
    scene.add(this.sun.target)
    this.toonSun.visible = false
    this.toonSun.shadow.mapSize.set(2048, 2048)
    scene.add(this.toonSun)
    scene.add(this.toonSun.target)
    this.studioKey.visible = false
    this.studioKey.shadow.mapSize.set(2048, 2048)
    scene.add(this.studioKey)
    scene.add(this.studioKey.target)
    this.floorMaterial = new THREE.ShaderMaterial({
      vertexShader: FLOOR_VERT,
      fragmentShader: FLOOR_FRAG,
      uniforms: {
        uMap: { value: null },
        uMatrix: { value: this.studioKey.shadow.matrix },
        uMapSize: { value: this.studioKey.shadow.mapSize },
        uRadius: { value: 6 },
        uBias: { value: -0.0006 },
        uDepthPerMm: { value: 0.0001 },
        uHigh: { value: 220 },
        uHard: { value: 0.35 },
        uColor: { value: new THREE.Color(0, 0, 0) },
        uOpacity: { value: 0.3 },
        uOn: { value: 0 }
      },
      transparent: true,
      premultipliedAlpha: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide
    })
    // 一大块地（400 米见方，毫米单位）：远处一样是底色，看不出边
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(4e5, 4e5).rotateX(-Math.PI / 2), this.floorMaterial)
    this.floor.frustumCulled = false
    this.floor.raycast = () => undefined
    this.floorScene.add(this.floor)
  }

  /** 要在场景前面先画的底：天空、云，或者白色影棚的底色和地面投影 */
  get hasBackdrop(): boolean {
    return this.sky.hasBackdrop || Boolean(this.studioDesc)
  }

  /**
   * 画底：白色影棚的底色 → 天空和云 → 影棚地面（只画投影）。target = 画进哪里（null = 渲染器自己的画布）；
   * camera = 这一帧的摄像机（地面那一遍要用，用完照原样还回去）
   */
  renderBackdrop(target: THREE.WebGLRenderTarget | null, camera: THREE.Camera): void {
    const r = this.renderer
    const studio = this.studioDesc
    const autoClear = r.autoClear
    r.autoClear = false
    try {
      if (studio?.background) {
        r.setRenderTarget(target)
        r.setClearColor(this.backdropColor, 1)
        r.clear(true, false, false)
        r.setClearColor(0x000000, 0)
      }
      this.sky.renderBackdrop(target)
      if (studio?.shadow && this.floor.visible && this.studioKey.castShadow) {
        r.setRenderTarget(target)
        // 先让 three 画好这一帧的投影贴图：整个主场景换成不出颜色的材质过一遍（画面上什么都不留）
        const override = this.scene.overrideMaterial
        this.scene.overrideMaterial = this.shadowOnly
        try {
          r.render(this.scene, camera)
        } finally {
          this.scene.overrideMaterial = override
        }
        const map = this.studioKey.shadow.map?.depthTexture ?? null
        if (map) {
          const u = this.floorMaterial.uniforms
          u.uMap.value = map
          u.uOn.value = 1
          // 地面跟着摄像机挪（400 米够大，但摄像机飞远了也不会看到地的边）
          this.floor.position.set(camera.position.x, studio.floorY, camera.position.z)
          this.floor.updateMatrixWorld()
          r.setRenderTarget(target)
          r.render(this.floorScene, camera)
        }
      }
    } finally {
      r.autoClear = autoClear
    }
  }

  update(desc: SceneDesc, camera: THREE.Camera, width: number, height: number, models: readonly ModelView[], lights: readonly LightView[]): void {
    setToneUniforms(this.uniforms, desc.render)
    this.sky.update(desc, camera, width, height)
    const atmosphere = desc.atmosphere ?? null
    // 雾
    const fog = atmosphere?.fog ?? null
    if (fog && atmosphere) {
      const color = fog.color ? linearColor(fog.color) : autoFogColor(atmosphere, new THREE.Color())
      this.uniforms.s3dFogColor.value.copy(color)
      this.uniforms.s3dFog.value.set(3.912 / (fog.visibility * 1000), 1 / (fog.height * 1000), 1, 0)
      this.cardFog.density = fog.planes ? 3.912 / (fog.visibility * 1000) : 0
      this.cardFog.color.copy(color).convertLinearToSRGB()
    } else {
      this.uniforms.s3dFog.value.set(0, 0, 0, 0)
      this.cardFog.density = 0
    }
    // 场景范围（太阳光的投影要罩住它）：按看得见的模型算，没有模型按 5 米
    scratchBox.makeEmpty()
    for (const view of models) {
      if (!view.mesh.visible || !view.mesh.geometry.attributes.position) continue
      const geometry = view.mesh.geometry
      if (!geometry.boundingSphere) geometry.computeBoundingSphere()
      const sphere = geometry.boundingSphere
      if (!sphere) continue
      scratchSphere.copy(sphere).applyMatrix4(view.mesh.matrixWorld)
      scratchBox.expandByPoint(scratchV.copy(scratchSphere.center).addScalar(scratchSphere.radius))
      scratchBox.expandByPoint(scratchV.copy(scratchSphere.center).addScalar(-scratchSphere.radius))
    }
    const center = new THREE.Vector3()
    let radius = 5000
    if (!scratchBox.isEmpty()) {
      scratchBox.getBoundingSphere(scratchSphere)
      center.copy(scratchSphere.center)
      radius = Math.max(200, scratchSphere.radius)
    }
    // 节点上的灯：太阳光按场景范围摆，点光 / 聚光按缩放补强度
    let anyLight = false
    for (const view of lights) {
      const d = view.desc
      if (!d) continue
      anyLight ||= d.intensity > 0
      view.group.updateWorldMatrix(true, false)
      view.group.matrixWorld.decompose(scratchV, scratchQ, scratchS)
      const ws = Math.max(1e-6, (Math.abs(scratchS.x) + Math.abs(scratchS.y) + Math.abs(scratchS.z)) / 3)
      const light = view.light
      if (view.root) {
        if (light.parent !== this.scene) this.scene.add(light)
        const sun = light as THREE.DirectionalLight
        if (sun.target.parent !== this.scene) this.scene.add(sun.target)
        const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(scratchQ).normalize()
        placeSun(sun, dir, center, radius)
        light.intensity = d.intensity
      } else if ((light as THREE.PointLight).isPointLight || (light as THREE.SpotLight).isSpotLight) {
        const point = light as THREE.PointLight
        point.intensity = d.intensity * MM2 * ws * ws
        point.distance = d.range * ws
        point.decay = 2
        if (light.castShadow) {
          const cam = point.shadow.camera as THREE.PerspectiveCamera
          cam.near = Math.max(1, radius * 0.002)
          cam.far = d.range > 0 ? d.range * ws : radius * 6 + scratchV.distanceTo(center)
          cam.updateProjectionMatrix()
        }
      } else {
        light.intensity = d.intensity
      }
      light.visible = d.intensity > 0
    }
    // 天气大气的太阳光
    const sunOn = Boolean(atmosphere && atmosphere.sun.light && atmosphere.sun.intensity > 0)
    this.sun.visible = sunOn
    if (sunOn && atmosphere) {
      linearColor(atmosphere.sun.color, this.sun.color)
      this.sun.intensity = atmosphere.sun.intensity
      this.sun.castShadow = atmosphere.sun.shadow && models.some((view) => view.mesh.castShadow && view.mesh.visible)
      const towards = new THREE.Vector3(...atmosphere.sun.direction).normalize().negate()
      placeSun(this.sun, towards, center, radius)
    } else {
      this.sun.castShadow = false
    }
    // 卡通主光的投影
    const toon = desc.render?.toon
    const toonShadow = Boolean(toon?.on && toon.shadows && models.some((view) => view.mesh.castShadow && view.mesh.visible))
    this.toonSun.visible = toonShadow
    this.toonSun.castShadow = toonShadow
    if (toonShadow && toon) {
      placeSun(this.toonSun, new THREE.Vector3(...toon.light).normalize().negate(), center, radius)
      this.toonSun.shadow.radius = 1.5
    }
    // 白色影棚：主光（照模型、投影）、地面投影、底色
    const studio = desc.studio ?? null
    this.studioDesc = studio
    const key = studio?.key ?? null
    const casters = models.some((view) => view.mesh.castShadow && view.mesh.visible)
    this.studioKey.visible = Boolean(key)
    this.studioKey.castShadow = Boolean(key?.shadow && casters)
    if (studio && key) {
      linearColor(key.color, this.studioKey.color)
      this.studioKey.intensity = key.intensity
      placeSun(this.studioKey, new THREE.Vector3(...key.direction).normalize().negate(), center, radius)
      // 模型身上的投影稍微软一点；地面上的软硬在地面自己的着色器里（投影柔和）
      this.studioKey.shadow.radius = 3
      this.studioKey.shadow.normalBias = Math.max(1, radius / 1500)
    }
    const shadow = studio?.shadow ?? null
    this.floor.visible = Boolean(studio && shadow)
    if (studio && shadow) {
      const u = this.floorMaterial.uniforms
      displayColor(shadow.color, u.uColor.value as THREE.Color)
      u.uOpacity.value = shadow.opacity
      u.uRadius.value = 1.5 + shadow.softness * 3
      u.uHard.value = shadow.contact
      // 投影贴图的深度 0..1 = 主光投影相机的 near..far（毫米，见 placeSun）
      const cam = this.studioKey.shadow.camera
      u.uDepthPerMm.value = 1 / Math.max(1, cam.far - cam.near)
      // 离地 22 厘米算「高处」：沿着光线方向量（主光越斜，同样的高度在投影贴图里隔得越远）
      u.uHigh.value = 220 / Math.max(0.2, key?.direction[1] ?? 1)
      u.uOn.value = 0
    }
    if (studio?.background) displayColor(studio.background, this.backdropColor)
    // 环境光照：天空的；白色影棚给中性的影棚环境（强度按影棚节点）；没有天空也没有任何灯、又有模型时，也给一个中性的影棚环境，导进来的模型不至于一片黑
    let env: THREE.Texture | null = this.sky.environment()
    let envIntensity = atmosphere?.env.intensity ?? 1
    if (!env && studio) {
      env = studio.env > 0 ? this.studio() : null
      envIntensity = studio.env
    } else if (!env && !atmosphere && !anyLight && models.length) {
      env = this.studio()
      envIntensity = 1
    }
    this.scene.environment = env
    this.scene.environmentIntensity = envIntensity
  }

  private studio(): THREE.Texture {
    if (!this.roomEnv) {
      this.pmrem ??= new THREE.PMREMGenerator(this.renderer)
      const room = new RoomEnvironment()
      this.roomEnv = this.pmrem.fromScene(room, 0.04)
      room.traverse((object) => {
        const mesh = object as THREE.Mesh
        mesh.geometry?.dispose()
        const material = mesh.material as THREE.Material | THREE.Material[] | undefined
        if (Array.isArray(material)) material.forEach((item) => item.dispose())
        else material?.dispose()
      })
    }
    return this.roomEnv.texture
  }

  dispose(): void {
    this.sky.dispose()
    this.roomEnv?.dispose()
    this.pmrem?.dispose()
    this.sun.removeFromParent()
    this.sun.target.removeFromParent()
    this.sun.shadow.map?.dispose()
    this.sun.dispose()
    this.toonSun.removeFromParent()
    this.toonSun.target.removeFromParent()
    this.toonSun.shadow.map?.dispose()
    this.toonSun.dispose()
    this.studioKey.removeFromParent()
    this.studioKey.target.removeFromParent()
    this.studioKey.shadow.map?.dispose()
    this.studioKey.dispose()
    this.floor.geometry.dispose()
    this.floorMaterial.dispose()
    this.shadowOnly.dispose()
    if (this.scene.environment) this.scene.environment = null
  }
}

/** 平行光（太阳）：朝 dir 照，摆在场景中心逆着光的方向，投影的正交相机刚好罩住场景 */
function placeSun(sun: THREE.DirectionalLight, dir: THREE.Vector3, center: THREE.Vector3, radius: number): void {
  const distance = radius * 3
  sun.position.copy(center).addScaledVector(dir, -distance)
  sun.target.position.copy(center)
  sun.updateMatrixWorld()
  sun.target.updateMatrixWorld()
  const cam = sun.shadow.camera
  cam.left = -radius * 1.1
  cam.right = radius * 1.1
  cam.top = radius * 1.1
  cam.bottom = -radius * 1.1
  cam.near = Math.max(1, distance - radius * 1.6)
  cam.far = distance + radius * 1.6
  cam.updateProjectionMatrix()
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = Math.max(0.5, radius / 2000)
  sun.shadow.radius = 2
}
