/**
 * 3D合成的「三渲二」（卡通渲染）：模型按平涂色分两档明暗（亮面 / 暗面，边界很硬），外面一圈粗细固定的墨线，
 * 看起来像手绘动画（三渲二），不像 PBR 的塑料感。
 *
 * - 卡通材质（makeToonMaterial）：自己写的着色器（ShaderMaterial），不吃 PBR 的灯光和环境光照：
 *   亮暗只看「表面朝不朝向卡通主光」（ndl 过一个阈值就是亮面）+ 主光的投影（three 的阴影贴图），
 *   暗面 = 基础色 × 暗面色调（偏冷的紫灰，像动画里的阴影色），颜色不做色调映射（平涂色就是设定的颜色）。
 *   支持贴图、顶点色、镂空 / 半透明、双面、平直着色（低多边形的硬边，用屏幕导数算面法线）、骨骼蒙皮。
 * - 描边（makeOutlineMaterial）：法线外扩的反面壳（inverted hull），在裁剪空间里按像素外扩 —— 远近一样粗；
 *   细的部件（麦秆、细棍）线不超过它在画面上粗细的一半，远看不会整根被描黑。
 *   外扩用的是「按位置合并后的平滑法线」（ensureOutlineNormal），低多边形的硬边模型描边也不会在转角裂开。
 * - 卡通天空（ToonSky）：平涂渐变的天（sky.ts 画），颜色和卡通材质一样不做色调映射。
 * - 深度：和卡片、PBR 模型同一把对数深度尺（gl_FragDepth），前后遮挡才对。
 * - 自动上色（toonAutoColor）：模型的材质是白模 / 灰模时，按物体名、材质名里的关键词（草、木、屋顶、皮肤、水…）
 *   从调色板里挑一个颜色，挑不到按序号轮着给 —— 从 Blender 导进来的白模直接就是一套和谐的动画配色。
 *
 * 场景级的设置在渲染3D 节点上（风格 = 卡通、主光方向、暗面、描边…，见 evaluate.ts 的 ToonSettings），
 * 模型节点上可以单独改（着色方式、描边粗细 / 颜色、自动上色）。
 */
import * as THREE from 'three'

/** 和 lighting.ts / render.ts 一样的对数深度（卡片、模型、描边要是同一把尺子） */
const DEPTH_FAR = 1e7

export type ToonSettings = {
  /** 渲染3D 的风格是卡通（场景里「着色方式 = 跟随场景」的模型都按卡通画） */
  on: boolean
  /** 暗面压暗多少（0..1） */
  shade: number
  /** 暗面色调（#rrggbb，乘在基础色上） */
  shadeColor: string
  /** 亮暗分界（表面朝向主光的程度，-1..1；越大暗面越多） */
  edge: number
  /** 分界的软硬（0 = 一刀切） */
  soft: number
  /** 描边粗细（像素，按 1080 高折算；0 = 不描） */
  outline: number
  outlineColor: string
  /** 指向主光的单位向量（场景坐标，Y 朝上） */
  light: [number, number, number]
  /** 主光投影（物体在地上的影子，也是暗面色） */
  shadows: boolean
  /** 白模 / 灰模自动上色 */
  autoColor: boolean
  palette: ToonPalette
  /** 卡通天空（平涂渐变：头顶 → 地平线，地平线以下是地色）；null = 不画（透明底，或者用天气大气的天空） */
  sky: ToonSky | null
}

export type ToonSky = { top: string; horizon: string; ground: string }

export type ToonPalette = 'warm' | 'pastel' | 'vivid' | 'dusk'

export const TOON_DEFAULTS = {
  shade: 45,
  shadeColor: '#6f6390',
  edge: 0.08,
  soft: 0.03,
  outline: 4.5,
  outlineColor: '#2a211c',
  /** 从镜头左前上方照（方位 180° = 镜头背后）：正面亮、影子落在物体后面，和动画里一样干净 */
  lightAzimuth: 215,
  lightElevation: 58,
  shadows: true,
  autoColor: true,
  palette: 'warm',
  /** 默认不画卡通天空（3D合成默认透明底，叠在别的轨道上）；整片都是 3D 场景时打开 */
  sky: false,
  skyTop: '#6fbbe6',
  skyHorizon: '#e4f3ef',
  skyGround: '#cfa95a'
} as const

// ── 共用的 uniform（每帧渲染前设：画面尺寸、主光方向）──

const shared = {
  uToonLight: { value: new THREE.Vector3(0.3, 0.8, 0.5).normalize() },
  uToonRes: { value: new THREE.Vector2(1920, 1080) }
}

let active: ToonSettings | null = null
/** 同步场景前调：这个场景的卡通设置（渲染3D 节点上的；模型「着色方式 = 跟随场景」时看它） */
export function setActiveToon(settings: ToonSettings | null | undefined): void {
  active = settings ?? null
}
export function activeToon(): ToonSettings | null {
  return active
}

/** 渲染前调：画面尺寸（描边按像素外扩）、卡通主光方向（指向光） */
export function setToonFrame(width: number, height: number, light?: readonly [number, number, number] | null): void {
  shared.uToonRes.value.set(Math.max(1, width), Math.max(1, height))
  if (light) shared.uToonLight.value.set(light[0], light[1], light[2]).normalize()
}

// ── 着色器 ──

const DEPTH_GLSL = /* glsl */ `
float s3dDepth(float z) { return clamp(log2(1.0 + max(z, 0.0)) * ${(1 / Math.log2(1 + DEPTH_FAR)).toPrecision(9)}, 0.0, 1.0); }`

const TOON_VERT = /* glsl */ `
#include <common>
#include <color_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
uniform mat3 uMapXform;
varying vec2 vToonUv;
varying vec3 vToonN;
varying vec3 vToonW;
varying float vS3dViewZ;
void main() {
  vToonUv = (uMapXform * vec3(uv, 1.0)).xy;
  #include <color_vertex>
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  #include <project_vertex>
  #include <worldpos_vertex>
  #include <shadowmap_vertex>
  vToonN = normalize(mat3(modelMatrix) * objectNormal);
  vToonW = (modelMatrix * vec4(transformed, 1.0)).xyz;
  vS3dViewZ = -mvPosition.z;
}`

const TOON_FRAG = /* glsl */ `
#include <common>
#include <packing>
#include <color_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
uniform vec3 uColor;
uniform sampler2D uMap;
uniform float uHasMap;
uniform float uOpacity;
uniform float uAlphaTest;
uniform float uBlend;
uniform vec3 uShadeTint;
uniform float uShade;
uniform float uEdge;
uniform float uSoft;
uniform float uFlat;
uniform float uShadowOn;
uniform vec3 uToonLight;
varying vec2 vToonUv;
varying vec3 vToonN;
varying vec3 vToonW;
varying float vS3dViewZ;
${DEPTH_GLSL}
vec3 toonSrgb(vec3 c) {
  return mix(pow(c, vec3(0.41666)) * 1.055 - vec3(0.055), c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308))));
}
void main() {
  vec4 base = vec4(uColor, uOpacity);
  if (uHasMap > 0.5) base *= texture2D(uMap, vToonUv);
  #if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
  base.rgb *= vColor.rgb;
  #endif
  if (base.a < uAlphaTest) discard;
  vec3 n = uFlat > 0.5 ? normalize(cross(dFdx(vToonW), dFdy(vToonW))) : normalize(vToonN);
  if (uFlat < 0.5 && !gl_FrontFacing) n = -n;
  float ndl = dot(n, uToonLight);
  float lit = uSoft > 0.0005 ? smoothstep(uEdge - uSoft, uEdge + uSoft, ndl) : step(uEdge, ndl);
  #ifdef USE_SHADOWMAP
  if (uShadowOn > 0.5) lit *= smoothstep(0.35, 0.65, getShadowMask());
  #endif
  vec3 shadeMul = mix(vec3(1.0), uShadeTint, uShade);
  vec3 c = base.rgb * mix(shadeMul, vec3(1.0), lit);
  float a = uBlend > 0.5 ? base.a : 1.0;
  gl_FragColor = vec4(toonSrgb(max(c, vec3(0.0))) * a, a);
  gl_FragDepth = s3dDepth(vS3dViewZ);
}`

const OUTLINE_VERT = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
attribute vec3 outlineNormal;
attribute float outlineThick;
uniform float uWidth;
uniform vec2 uToonRes;
varying float vS3dViewZ;
void main() {
  vec3 objectNormal = outlineNormal;
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
  vec4 clip = projectionMatrix * mvPosition;
  vec3 nView = normalize(normalMatrix * objectNormal);
  vec2 nClip = (projectionMatrix * vec4(nView, 0.0)).xy;
  float len = length(nClip);
  // 按像素外扩（宽度按 1080 高折算）：远近一样粗
  float unit = uToonRes.y / 1080.0;
  float px = uWidth * unit;
  // 细的部件（麦秆、细棍、远处的小东西）：线不超过它在画面上粗细的一半，不然整根被描成黑的（最细 0.8 像素）
  if (outlineThick > 0.0) {
    float s = (length(modelMatrix[0].xyz) + length(modelMatrix[1].xyz) + length(modelMatrix[2].xyz)) / 3.0;
    float thickPx = outlineThick * s * projectionMatrix[1][1] * 0.5 * uToonRes.y / max(abs(clip.w), 1e-6);
    px = min(px, max(thickPx * 0.5, 0.8 * unit));
  }
  if (len > 1e-6) clip.xy += (nClip / len) * px * 2.0 / uToonRes * clip.w;
  gl_Position = clip;
  // 稍微往镜头这边挪一点（万分之 1.5）：贴着地面的那一圈描边不和地面抢深度（物体自己的正面比背面近得多，照样盖得住壳）
  vS3dViewZ = -mvPosition.z * 0.99985;
}`

const OUTLINE_FRAG = /* glsl */ `
uniform vec3 uInk;
uniform float uOpacity;
varying float vS3dViewZ;
${DEPTH_GLSL}
void main() {
  gl_FragColor = vec4(uInk * uOpacity, uOpacity);
  gl_FragDepth = s3dDepth(vS3dViewZ);
}`

export type ToonMaterial = THREE.ShaderMaterial & { userData: { toon: true } }

export function makeToonMaterial(): ToonMaterial {
  const material = new THREE.ShaderMaterial({
    vertexShader: TOON_VERT,
    fragmentShader: TOON_FRAG,
    lights: true,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.lights,
      {
        uColor: { value: new THREE.Color(1, 1, 1) },
        uMap: { value: null },
        uHasMap: { value: 0 },
        uMapXform: { value: new THREE.Matrix3() },
        uOpacity: { value: 1 },
        uAlphaTest: { value: 0 },
        uBlend: { value: 0 },
        uShadeTint: { value: new THREE.Color(0.5, 0.45, 0.62) },
        uShade: { value: 0.45 },
        uEdge: { value: 0.08 },
        uSoft: { value: 0.03 },
        uFlat: { value: 0 },
        uShadowOn: { value: 1 }
      }
    ])
  }) as ToonMaterial
  // 主光方向是所有卡通材质共用的同一个 uniform（setToonFrame 改一次全都变）
  material.uniforms.uToonLight = shared.uToonLight
  material.userData.toon = true
  return material
}

export function makeOutlineMaterial(): THREE.ShaderMaterial {
  const material = new THREE.ShaderMaterial({
    vertexShader: OUTLINE_VERT,
    fragmentShader: OUTLINE_FRAG,
    side: THREE.BackSide,
    uniforms: {
      uWidth: { value: 3 },
      uInk: { value: new THREE.Color(0.02, 0.015, 0.01) },
      uOpacity: { value: 1 }
    }
  })
  material.uniforms.uToonRes = shared.uToonRes
  return material
}

/** 卡通材质这一帧的参数（颜色都是 #rrggbb 的 sRGB，这里换成线性） */
export type ToonLook = {
  color: string
  map: THREE.Texture | null
  vertexColors: boolean
  opacity: number
  alphaTest: number
  blend: boolean
  doubleSided: boolean
  flat: boolean
  shade: number
  shadeColor: string
  edge: number
  soft: number
  shadows: boolean
}

export function syncToonMaterial(material: THREE.ShaderMaterial, look: ToonLook, toLinear: (hex: string, target: THREE.Color) => THREE.Color): void {
  const u = material.uniforms
  toLinear(look.color, u.uColor.value as THREE.Color)
  const map = look.map
  if (map) {
    map.updateMatrix()
      ; (u.uMapXform.value as THREE.Matrix3).copy(map.matrix)
  }
  u.uMap.value = map
  u.uHasMap.value = map ? 1 : 0
  u.uOpacity.value = look.opacity
  u.uAlphaTest.value = look.alphaTest
  u.uBlend.value = look.blend ? 1 : 0
  toLinear(look.shadeColor, u.uShadeTint.value as THREE.Color)
  u.uShade.value = look.shade
  u.uEdge.value = look.edge
  u.uSoft.value = look.soft
  u.uFlat.value = look.flat ? 1 : 0
  u.uShadowOn.value = look.shadows ? 1 : 0
  const blend = look.blend
  const side = look.doubleSided ? THREE.DoubleSide : THREE.FrontSide
  const vc = look.vertexColors
  if (material.transparent !== blend || material.side !== side || material.vertexColors !== vc) {
    material.transparent = blend
    material.depthWrite = !blend
    material.premultipliedAlpha = blend
    material.side = side
    material.vertexColors = vc
    material.needsUpdate = true
  }
}

export function syncOutlineMaterial(material: THREE.ShaderMaterial, width: number, ink: string, opacity: number, toLinear: (hex: string, target: THREE.Color) => THREE.Color): void {
  material.uniforms.uWidth.value = width
  toLinear(ink, material.uniforms.uInk.value as THREE.Color)
  material.uniforms.uOpacity.value = opacity
  const blend = opacity < 0.999
  if (material.transparent !== blend) {
    material.transparent = blend
    material.depthWrite = !blend
    material.needsUpdate = true
  }
}

// ── 描边用的平滑法线（按位置合并：硬边模型的描边不在转角裂开）──

type OutlineAttrs = { normal: THREE.BufferAttribute; thick: THREE.BufferAttribute }

/** 对称 3×3 矩阵（行优先 9 个数）的三条特征向量（雅可比旋转），返回 [x0,y0,z0, x1,y1,z1, x2,y2,z2] */
function eigenAxes3(m: number[]): number[] {
  const a = m.slice()
  // v 的三列是特征向量
  const v = [1, 0, 0, 0, 1, 0, 0, 0, 1]
  for (let sweep = 0; sweep < 12; sweep += 1) {
    const off = Math.abs(a[1] as number) + Math.abs(a[2] as number) + Math.abs(a[5] as number)
    if (off < 1e-14) break
    for (const [p, q] of [[0, 1], [0, 2], [1, 2]] as Array<[number, number]>) {
      const apq = a[p * 3 + q] as number
      if (Math.abs(apq) < 1e-18) continue
      const app = a[p * 3 + p] as number
      const aqq = a[q * 3 + q] as number
      const theta = (aqq - app) / (2 * apq)
      const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1))
      const c = 1 / Math.sqrt(t * t + 1)
      const s = t * c
      // A ← Jᵀ A J
      for (let k = 0; k < 3; k += 1) {
        const akp = a[k * 3 + p] as number
        const akq = a[k * 3 + q] as number
        a[k * 3 + p] = c * akp - s * akq
        a[k * 3 + q] = s * akp + c * akq
      }
      for (let k = 0; k < 3; k += 1) {
        const apk = a[p * 3 + k] as number
        const aqk = a[q * 3 + k] as number
        a[p * 3 + k] = c * apk - s * aqk
        a[q * 3 + k] = s * apk + c * aqk
      }
      for (let k = 0; k < 3; k += 1) {
        const vkp = v[k * 3 + p] as number
        const vkq = v[k * 3 + q] as number
        v[k * 3 + p] = c * vkp - s * vkq
        v[k * 3 + q] = s * vkp + c * vkq
      }
    }
  }
  return [v[0], v[3], v[6], v[1], v[4], v[7], v[2], v[5], v[8]] as number[]
}

const outlineNormals = new WeakMap<THREE.BufferAttribute | THREE.InterleavedBufferAttribute, OutlineAttrs>()

/**
 * 给几何体挂上 outlineNormal（同一份位置数据只算一次；按材质拆开的几块共用位置数据，也共用这份），
 * 和 outlineThick：每个顶点所在「连着的那一块」（按位置合并后连通的三角形）有多粗 ——
 * 包围盒三条边排序后中间那条（细棍 = 直径，薄板 = 板宽，球 = 直径），文件单位。描边按它限粗（见 OUTLINE_VERT）。
 */
export function ensureOutlineNormal(geometry: THREE.BufferGeometry): boolean {
  if (geometry.getAttribute('outlineNormal')) return true
  const pos = geometry.getAttribute('position') as THREE.BufferAttribute | undefined
  if (!pos || pos.count < 3) return false
  let attrs = outlineNormals.get(pos)
  if (!attrs) {
    const count = pos.count
    const index = geometry.getIndex()
    const acc = new Float32Array(count * 3)
    // 位置量化到 0.01 毫米（文件单位米 → 1e-5）合并：每个顶点 → 合并后的位置编号
    const ids = new Map<string, number>()
    const idOf = new Int32Array(count)
    for (let i = 0; i < count; i += 1) {
      const k = `${Math.round(pos.getX(i) * 1e5)},${Math.round(pos.getY(i) * 1e5)},${Math.round(pos.getZ(i) * 1e5)}`
      let id = ids.get(k)
      if (id === undefined) {
        id = ids.size
        ids.set(k, id)
      }
      idOf[i] = id
    }
    const unique = ids.size
    const sum = new Float32Array(unique * 3)
    // 连通块：并查集
    const parent = new Int32Array(unique)
    for (let i = 0; i < unique; i += 1) parent[i] = i
    const find = (x: number): number => {
      let r = x
      while (parent[r] !== r) r = parent[r] as number
      while (parent[x] !== r) {
        const next = parent[x] as number
        parent[x] = r
        x = next
      }
      return r
    }
    const join = (x: number, y: number): void => {
      const rx = find(x)
      const ry = find(y)
      if (rx !== ry) parent[rx] = ry
    }
    const a = new THREE.Vector3()
    const b = new THREE.Vector3()
    const c = new THREE.Vector3()
    const e1 = new THREE.Vector3()
    const e2 = new THREE.Vector3()
    const tri = index ? index.count / 3 : count / 3
    for (let t = 0; t < tri; t += 1) {
      const i0 = index ? index.getX(t * 3) : t * 3
      const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1
      const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2
      a.fromBufferAttribute(pos, i0)
      b.fromBufferAttribute(pos, i1)
      c.fromBufferAttribute(pos, i2)
      // 面积加权（叉积长度就是两倍面积）
      const n = e1.subVectors(c, b).cross(e2.subVectors(a, b))
      for (const i of [i0, i1, i2]) {
        const id = idOf[i] as number
        sum[id * 3] = (sum[id * 3] as number) + n.x
        sum[id * 3 + 1] = (sum[id * 3 + 1] as number) + n.y
        sum[id * 3 + 2] = (sum[id * 3 + 2] as number) + n.z
      }
      join(idOf[i0] as number, idOf[i1] as number)
      join(idOf[i0] as number, idOf[i2] as number)
    }
    // 每块的包围盒：按这块自己的主轴（协方差的特征向量）量 —— 斜着的细杆也量得出是细的
    const stats = new Map<number, number[]>()
    for (let i = 0; i < count; i += 1) {
      const r = find(idOf[i] as number)
      const x = pos.getX(i)
      const y = pos.getY(i)
      const z = pos.getZ(i)
      let s = stats.get(r)
      if (!s) {
        s = new Array<number>(10).fill(0)
        stats.set(r, s)
      }
      const terms = [1, x, y, z, x * x, y * y, z * z, x * y, x * z, y * z]
      for (let k = 0; k < 10; k += 1) s[k] = (s[k] as number) + (terms[k] as number)
    }
    const axesOf = new Map<number, number[]>()
    for (const [r, s] of stats) {
      const n = s[0] as number
      const mx = (s[1] as number) / n
      const my = (s[2] as number) / n
      const mz = (s[3] as number) / n
      const cov = [
        (s[4] as number) / n - mx * mx, (s[7] as number) / n - mx * my, (s[8] as number) / n - mx * mz,
        (s[7] as number) / n - mx * my, (s[5] as number) / n - my * my, (s[9] as number) / n - my * mz,
        (s[8] as number) / n - mx * mz, (s[9] as number) / n - my * mz, (s[6] as number) / n - mz * mz
      ]
      // 三条主轴 + 每条轴上投影的最小 / 最大
      axesOf.set(r, [...eigenAxes3(cov), Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity])
    }
    for (let i = 0; i < count; i += 1) {
      const ax = axesOf.get(find(idOf[i] as number)) as number[]
      const x = pos.getX(i)
      const y = pos.getY(i)
      const z = pos.getZ(i)
      for (let k = 0; k < 3; k += 1) {
        const d = x * (ax[k * 3] as number) + y * (ax[k * 3 + 1] as number) + z * (ax[k * 3 + 2] as number)
        if (d < (ax[9 + k * 2] as number)) ax[9 + k * 2] = d
        if (d > (ax[10 + k * 2] as number)) ax[10 + k * 2] = d
      }
    }
    const thickOf = new Map<number, number>()
    for (const [r, ax] of axesOf) {
      const ext = [0, 1, 2].map((k) => (ax[10 + k * 2] as number) - (ax[9 + k * 2] as number)).sort((p, q) => p - q)
      thickOf.set(r, ext[1] as number)
    }
    const thick = new Float32Array(count)
    for (let i = 0; i < count; i += 1) {
      const id = idOf[i] as number
      const x = sum[id * 3] as number
      const y = sum[id * 3 + 1] as number
      const z = sum[id * 3 + 2] as number
      const l = Math.hypot(x, y, z)
      if (l > 0) {
        acc[i * 3] = x / l
        acc[i * 3 + 1] = y / l
        acc[i * 3 + 2] = z / l
      } else {
        acc[i * 3 + 1] = 1
      }
      thick[i] = thickOf.get(find(id)) ?? 0
    }
    attrs = { normal: new THREE.BufferAttribute(acc, 3), thick: new THREE.BufferAttribute(thick, 1) }
    outlineNormals.set(pos, attrs)
  }
  geometry.setAttribute('outlineNormal', attrs.normal)
  geometry.setAttribute('outlineThick', attrs.thick)
  return true
}

// ── 自动上色 ──

type Swatch = { keys: RegExp; colors: Record<ToonPalette, string> }

const sw = (keys: RegExp, warm: string, pastel: string, vivid: string, dusk: string): Swatch => ({ keys, colors: { warm, pastel, vivid, dusk } })

/** 关键词 → 颜色（先匹配上的先用；中英文都认，Blender 里的物体名、材质名常见写法） */
const SWATCHES: Swatch[] = [
  sw(/skin|face|head|hand|body|皮肤|脸|头|手|身体/i, '#f4e6d0', '#f7e3d6', '#ffd9b8', '#e7c9b6'),
  sw(/hair|头发|胡/i, '#4a3426', '#6b4f45', '#3a2a22', '#3a2d33'),
  sw(/grass|lawn|草|草地|field|meadow/i, '#9cb85a', '#b6d39a', '#7fcf4a', '#6f8f5a'),
  sw(/wheat|straw|hay|麦|稻|干草|稻草/i, '#e0b85a', '#f1d58d', '#ffc93c', '#c9a15a'),
  sw(/leaf|leaves|tree|bush|foliage|canopy|树叶|树冠|灌木|叶/i, '#6f9a45', '#9cc48a', '#4fbf4a', '#557a52'),
  sw(/trunk|bark|branch|树干|树枝/i, '#7a5638', '#9a7a62', '#8a5a2a', '#5e4a42'),
  sw(/wood|plank|board|fence|log|crate|door|木|板|栅栏|篱笆|门|箱/i, '#a8743f', '#c9a07a', '#c97a30', '#8a6448'),
  sw(/roof|tile|屋顶|瓦/i, '#b0503a', '#d98a7a', '#e04a30', '#8a4a50'),
  sw(/brick|wall|house|building|砖|墙|房|楼/i, '#d9a07a', '#f0cdb4', '#e58a5a', '#a87a72'),
  sw(/dirt|soil|mud|path|road|ground|earth|泥|土|路|地面|地/i, '#c8653a', '#e0a07e', '#d9592a', '#9a5e4a'),
  sw(/sand|desert|沙/i, '#e6c88a', '#f3e1b6', '#ffd27a', '#c7a982'),
  sw(/rock|stone|cliff|石|岩/i, '#8f8a86', '#b7b2b3', '#8a8f9a', '#6e6a75'),
  sw(/water|sea|river|lake|pool|水|海|河|湖/i, '#5aa8c8', '#9fd1e3', '#2fb4e8', '#4a7a9a'),
  sw(/poop|manure|sewage|粪|屎|污/i, '#7a5420', '#a07a4a', '#8a5a10', '#5e4428'),
  sw(/metal|steel|iron|chrome|铁|钢|金属/i, '#8a929c', '#b8bfc8', '#7a8ca0', '#666e7a'),
  sw(/glass|window|窗|玻璃/i, '#a8d8ea', '#cfeaf3', '#7fd8ff', '#7a9ab8'),
  sw(/snow|ice|雪|冰/i, '#eef4f8', '#f6fafc', '#ffffff', '#cfd8e6'),
  sw(/cloth|shirt|coat|jacket|衣|衫|外套/i, '#4f7fbf', '#8fb0dc', '#2f6fe0', '#4a5f8a'),
  sw(/pants|trouser|short|裤/i, '#6b4a2f', '#9a7a62', '#5a3a1a', '#4a3a3a'),
  sw(/shoe|boot|鞋|靴/i, '#5b3b24', '#7a5a48', '#4a2a14', '#3e2e2a'),
  sw(/hat|cap|帽/i, '#b08b52', '#d8bd8e', '#e0a040', '#8a7050'),
  sw(/fire|flame|火|焰/i, '#f0703a', '#f7a07a', '#ff5a1a', '#d0603a'),
  sw(/sky|天/i, '#a8d0e6', '#cfe6f2', '#6fc4ff', '#8a8fc0')
]

/** 都没匹配上：按序号轮着给（同一套里挑的、彼此搭） */
const CYCLE: Record<ToonPalette, string[]> = {
  warm: ['#e0b85a', '#c8653a', '#9cb85a', '#4f7fbf', '#a8743f', '#d98a6a', '#7a9a8a', '#b0503a'],
  pastel: ['#f1d58d', '#e0a07e', '#b6d39a', '#8fb0dc', '#c9a07a', '#f0b8c0', '#a8d0c8', '#d9a0c8'],
  vivid: ['#ffc93c', '#e04a30', '#4fbf4a', '#2f6fe0', '#c97a30', '#ff6fa0', '#2fc4b4', '#9a5fe0'],
  dusk: ['#c9a15a', '#9a5e4a', '#6f8f5a', '#4a5f8a', '#8a6448', '#a87a8a', '#5a7a7a', '#8a4a50']
}

export function toonAutoColor(name: string, index: number, palette: ToonPalette = 'warm'): string {
  for (const s of SWATCHES) if (s.keys.test(name)) return s.colors[palette]
  const list = CYCLE[palette]
  return list[((index % list.length) + list.length) % list.length] as string
}

/** 颜色算不算「没上过色」（白模 / 灰模，Blender 默认材质是 0.8 灰）：饱和度很低、又不暗（特意选的深色 / 黑色不算） */
export function isPlainColor(hex: string): boolean {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return true
  const n = parseInt(m[1] as string, 16)
  const r = ((n >> 16) & 255) / 255
  const g = ((n >> 8) & 255) / 255
  const b = (n & 255) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  return max - min < 0.06 && max > 0.35
}
