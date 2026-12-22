/**
 * 3D合成的三维渲染：整个页面只有一个 three.js 渲染器（预览、导出、合成帧取图共用），画完立刻拷进调用方自己的画布。
 *
 * 做法和第 0 阶段技术验证（tmp-audit/scene3d-spike）定下来的一致：
 * - 颜色直通：关色彩管理、不做色调映射、贴图不解码 —— 默认摄像机下和 2D 逐像素一样。
 * - 平面上的图是带透明的 2D 画布：贴图预乘 alpha，混合也按预乘算，免得半透明边缘反复换算出误差。
 * - 平面按到摄像机的距离由远到近画（一样远按 seq，上面的后画）；景深逐个平面模糊再叠。
 * - 光按中心远近排，穿插的平面（一块墙穿过一圈卡片）、又大又斜的平面会排错 —— 后画的整张盖上去，被挡住的那半截透出来。
 *   所以还开着深度：每张卡片画两遍（同一份网格分两组），先画颜色（只测深度，不写），再把不透明的像素写进深度；
 *   后画的平面在已经画过的不透明像素后面的部分就不画了。深度是沿视线的距离（毫米）取对数（见 DEPTH_GLSL），
 *   比较时留 1 毫米上下的余量：差不到这么多当一样远，还按先后（远近 → seq）叠 —— 排得对的画面和以前一模一样，
 *   只有原来叠错的地方变了。不到一半不透明的像素（软边的外侧、调得很淡的卡片、抠掉的地方）不写深度，照旧按先后叠；
 *   一半以上的写（叠错时「整个挡住」比「整个盖上去」更接近对的样子）。
 * - 跟随摄像机的平面（拍摄的素材）挂在摆成摄像机姿态的 anchor 下面：当背景的永远最先画、当前景的（抠好的人物）永远最后画，
 *   景深时都不模糊（背景垫在底下、前景最后盖上）。
 * - 卡片投影是平面背后的一块单独的面片（贴图是那张图的剪影模糊，compose.ts 做），紧挨着在它的卡片之前画。
 * - 画完马上 drawImage 到调用方的画布（preserveDrawingBuffer 关着，必须同一个同步段里拷走）。
 *
 * 场景按树建：变换3D、复制器是 THREE.Group，平面挂在下面；对象按求值给的 key 复用，没了的一起删。
 * 3D 视口（renderer 里的 viewportScene.ts）用这里导出的材质和摆放函数，所以视口和成片的卡片长得一样。
 * 曲线实例弯过的卡片（PlaneDesc.bend）是一张切成一条条的网格，顶点每帧按曲线重算；它自己会挡自己，画之前按远近重排三角形。
 * 包裹吸附的卡片（PlaneDesc.wrap）用同一种网格，顶点按 surface.ts 包到模型表面上（模型网格按几何体建一次 BVH），
 * 投不到的格子不画、边上那圈顶点挪到模型的轮廓上；参数、摆放没变就不重算，只是「包上去」在变时只插值。
 */
import * as THREE from 'three'
import { previewLog } from '../previewLog'
import { applyMat4, bendPoint, bendRigid, curveTurn, mulMat4, type CurveBend } from './curve'
import { LayerDof, type DofLayer } from './dof'
import {
  SENSOR_WIDTH_MM,
  objectMatrix,
  shadowKeyOf,
  shadowPad,
  type CameraDesc,
  type PieceMove,
  type PlaneDesc,
  type SceneDesc,
  type SceneObject,
  type Vec3
} from './evaluate'
import {
  LitRig,
  MODEL_UNIT_MM,
  disposeLightView,
  disposeModelView,
  makeLightView,
  makeModelView,
  setModelTransform,
  syncLightView,
  syncModelView,
  type LightView,
  type ModelView
} from './lighting'
import { modelAsset, modelPart } from './models'
import { setActiveToon, setToonFrame } from './toon'
import { buildSurface, invertMat4, wrapPoints, type Surface, type WrapSurface } from './surface'

THREE.ColorManagement.enabled = false

const DEG = Math.PI / 180

// ── 深度（见文件头）──

/** 深度按「沿视线离摄像机多远（毫米）」取对数映射到 0–1，到这么远为止（视口的摄像机最远看 5 千米） */
const DEPTH_FAR = 1e7
/** 比较深度时每张卡片留的余量（毫米）：两张一比，差不到两份余量当一样远（再加距离的十万分之一，远处深度缓冲一格更粗） */
const DEPTH_SLACK = 0.5
/** 不透明到这个程度的像素才写深度（挡后画的东西） */
const DEPTH_ALPHA = 0.5

/**
 * 卡片、投影的片元着色器共用的深度计算。24 位深度缓冲按对数分，相对精度处处一样：3 米处一格约 0.003 毫米，1 千米处约 1 毫米。
 * vViewZ = 沿视线离摄像机多远（毫米），vSlack = 这张卡片的余量（毫米，顶点着色器算好）
 */
const DEPTH_GLSL = /* glsl */ `
varying float vViewZ;
varying float vSlack;
float cardDepth(float z) { return clamp(log2(1.0 + max(z, 0.0)) * ${(1 / Math.log2(1 + DEPTH_FAR)).toPrecision(9)}, 0.0, 1.0); }
float slackAt(float z) { return vSlack + z * 1e-5; }`

/** 卡片和投影的着色器（成片和 3D 视口共用一份） */
export const SCENE3D_GLSL = {
  // gl_Position 的算法不能动（逐像素和 2D 对齐靠它）；深度另算一份沿视线的距离。
  // depthSlack = 余量（毫米）；depthSag = 弯卡片的小平面和真的曲面差多少（平面那一层组里的单位，按模型的缩放换成毫米）——
  // 几张弯卡片贴在同一条曲线上时它们一样远，不能因为网格切法不同互相啃出一道道缝
  vert: /* glsl */ `
uniform float depthSlack;
uniform float depthSag;
varying vec2 vUv;
varying float vViewZ;
varying float vSlack;
void main() {
  vUv = uv;
  vViewZ = -(modelViewMatrix * vec4(position, 1.0)).z;
  vSlack = depthSlack + 2.0 * depthSag * length(modelViewMatrix[0].xyz);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
  // 还没出图（hasMap = 0）时画一块半透明的暗底，只有视口会用到；圆角按像素算有向距离，抗锯齿一像素。
  // 颜色那一遍：深度往前挪一份余量去比（不写）；CARD_DEPTH = 深度那一遍：不透明的像素往后挪一份余量写进去（不出颜色）
  // fogDensity > 0：天气大气打开了「雾也盖住平面」，按沿视线的距离蒙一层雾色（颜色是屏幕上的颜色，预乘）
  card: /* glsl */ `
uniform sampler2D map;
uniform float opacity;
uniform float hasMap;
uniform vec2 size;
uniform float radius;
uniform float fogDensity;
uniform vec3 fogColor;
varying vec2 vUv;
${DEPTH_GLSL}
void main() {
  vec4 c = hasMap > 0.5 ? texture2D(map, vUv) : vec4(0.07, 0.08, 0.09, 0.55);
  c *= opacity;
  if (radius > 0.0) {
    vec2 p = (vUv - 0.5) * size;
    vec2 q = abs(p) - (size * 0.5 - vec2(radius));
    float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
    c *= clamp(0.5 - d / max(fwidth(d), 1e-3), 0.0, 1.0);
  }
#ifdef CARD_DEPTH
  if (c.a < ${DEPTH_ALPHA.toFixed(3)}) discard;
  gl_FragColor = c;
  gl_FragDepth = cardDepth(vViewZ + slackAt(vViewZ));
#else
  if (fogDensity > 0.0) c.rgb = mix(c.rgb, fogColor * c.a, clamp(1.0 - exp(-fogDensity * vViewZ), 0.0, 1.0));
  gl_FragColor = c;
  gl_FragDepth = cardDepth(vViewZ - slackAt(vViewZ));
#endif
}`,
  // 投影贴图只用 alpha（剪影），颜色、不透明度是参数：改颜色不用重新模糊。只测深度（被前面的不透明卡片挡住），不写
  shadow: /* glsl */ `
uniform sampler2D map;
uniform vec3 color;
uniform float opacity;
uniform float hasMap;
varying vec2 vUv;
${DEPTH_GLSL}
void main() {
  float a = hasMap > 0.5 ? texture2D(map, vUv).a * opacity : 0.0;
  gl_FragColor = vec4(color * a, a);
  gl_FragDepth = cardDepth(vViewZ - slackAt(vViewZ));
}`
}

/** 卡片 / 投影材质都有的深度参数（见 DEPTH_GLSL） */
function depthUniforms(): Record<string, THREE.IUniform> {
  return { depthSlack: { value: DEPTH_SLACK }, depthSag: { value: 0 } }
}

/**
 * 3D 视口画在卡片边上的线（卡片描边）：和卡片按同一套深度比，被前面不透明的卡片挡住的那段不画；不写深度。
 * 余量放得宽（2 毫米 + 距离的百分之一）：线贴着自己那张卡片的边，斜着看时同一个像素上卡片的深度和线差得不少，
 * 不能被自己那张卡片挡掉；被别的卡片挡住一般差得远得多。要永远画在最上面（选中的描边）就把 depthTest 关掉
 */
export function makeCardLineMaterial(color: number, opacity: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `
varying float vViewZ;
varying float vSlack;
void main() {
  vViewZ = -(modelViewMatrix * vec4(position, 1.0)).z;
  vSlack = 2.0 + vViewZ * 0.01;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
    fragmentShader: /* glsl */ `
uniform vec3 color;
uniform float opacity;
${DEPTH_GLSL}
void main() {
  gl_FragColor = vec4(color, opacity);
  gl_FragDepth = cardDepth(vViewZ - slackAt(vViewZ));
}`,
    uniforms: { color: { value: new THREE.Color(color) }, opacity: { value: opacity } },
    transparent: true,
    depthTest: true,
    depthWrite: false
  })
}

const PREMULTIPLIED = {
  transparent: true,
  depthTest: true,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.OneFactor,
  blendDstAlpha: THREE.OneMinusSrcAlphaFactor
} as const

/** 平面上的贴图：颜色直通、预乘 alpha、带 mipmap（斜着看、缩小看不闪） */
export function makeLayerTexture(): THREE.Texture {
  const texture = new THREE.Texture()
  texture.colorSpace = THREE.NoColorSpace
  texture.premultiplyAlpha = true
  texture.generateMipmaps = true
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.anisotropy = 8
  return texture
}

/**
 * 把一张画布放到贴图上（每画一帧都要调）。画布的尺寸和上一次不一样时，先把显卡上那一份放掉：
 * three 第一次上传时按那时的宽高分配显存（WebGL2 的 texStorage2D），以后只往里 texSubImage2D ——
 * 画布一换尺寸（剪辑页改了画幅、文字改了长短、纯色改了宽高），之后每次上传都失败（GL_INVALID_VALUE），
 * 平面上一直是旧图，还被按新的宽高拉伸（16:9 改成 9:16，画面被压扁）。
 * 放掉以后下次用到时按新尺寸重新分配；贴图对象照旧（材质里引用的还是它）。
 */
export function setTextureImage(texture: THREE.Texture, image: HTMLCanvasElement): void {
  const last = texture.userData.size as [number, number] | undefined
  if (last && (last[0] !== image.width || last[1] !== image.height)) texture.dispose()
  texture.userData.size = [image.width, image.height]
  texture.image = image
  texture.needsUpdate = true
}

/** 卡片颜色那一遍的材质（深度那一遍由 makeCardMesh 配上，和它共用一份参数） */
export function makeCardMaterial(texture: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: SCENE3D_GLSL.vert,
    fragmentShader: SCENE3D_GLSL.card,
    uniforms: {
      map: { value: texture },
      opacity: { value: 1 },
      hasMap: { value: 1 },
      size: { value: new THREE.Vector2(1, 1) },
      radius: { value: 0 },
      fogDensity: { value: 0 },
      fogColor: { value: new THREE.Color(0, 0, 0) },
      ...depthUniforms()
    },
    ...PREMULTIPLIED
  })
}

/** 卡片蒙不蒙雾（见卡片着色器的 fogDensity）：density = 每毫米，color = 屏幕上的雾色 */
export function setCardFog(material: THREE.ShaderMaterial, fog: { density: number; color: THREE.Color } | null): void {
  const u = material.uniforms
  if (!u.fogDensity) return
  u.fogDensity.value = fog?.density ?? 0
  if (fog) (u.fogColor.value as THREE.Color).copy(fog.color)
}

export function makeShadowMaterial(texture: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: SCENE3D_GLSL.vert,
    fragmentShader: SCENE3D_GLSL.shadow,
    uniforms: { map: { value: texture }, color: { value: new THREE.Color(0, 0, 0) }, opacity: { value: 1 }, hasMap: { value: 1 }, ...depthUniforms() },
    side: THREE.DoubleSide,
    ...PREMULTIPLIED
  })
}

/**
 * 卡片深度那一遍：和颜色那一遍同一个着色器（CARD_DEPTH），参数是同一个对象 —— 贴图、不透明度、圆角改一处两遍都跟着。
 * 也标成透明的，这样和颜色那一遍待在同一个队列里，按组的先后紧跟着画
 */
function makeCardDepthMaterial(color: THREE.ShaderMaterial): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: SCENE3D_GLSL.vert,
    fragmentShader: SCENE3D_GLSL.card,
    defines: { CARD_DEPTH: 1 },
    uniforms: color.uniforms,
    transparent: true,
    depthTest: true,
    depthWrite: true,
    colorWrite: false,
    blending: THREE.NoBlending
  })
}

/** 卡片网格分两组、都是整份网格：第 0 组用颜色材质、第 1 组用深度材质（换网格时要重新分） */
function passGroups(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  geometry.clearGroups()
  geometry.addGroup(0, Infinity, 0)
  geometry.addGroup(0, Infinity, 1)
  return geometry
}

/** 卡片网格：颜色、深度两遍（见文件头）。material = makeCardMaterial 建的颜色材质 */
export function makeCardMesh(material: THREE.ShaderMaterial): THREE.Mesh {
  const mesh = new THREE.Mesh(passGroups(new THREE.PlaneGeometry(1, 1)), [material, makeCardDepthMaterial(material)])
  mesh.frustumCulled = false
  return mesh
}

/** makeCardMesh 配的深度材质（别的网格返回 null） */
function depthPassOf(mesh: THREE.Mesh): THREE.ShaderMaterial | null {
  return Array.isArray(mesh.material) ? ((mesh.material[1] as THREE.ShaderMaterial | undefined) ?? null) : null
}

/** 放掉卡片网格的几何体和两遍的材质（贴图归调用方） */
export function disposeCardMesh(mesh: THREE.Mesh): void {
  mesh.geometry.dispose()
  for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) material.dispose()
}

/** 位置 / 旋转（度，Y→X→Z）/ 等比缩放摆到一个 three 物体上 */
export function setObjectTransform(object: THREE.Object3D, t: { position: Vec3; rotation: Vec3; scale: number }): void {
  object.position.set(t.position[0], t.position[1], t.position[2])
  object.rotation.set(t.rotation[0] * DEG, t.rotation[1] * DEG, t.rotation[2] * DEG, 'YXZ')
  object.scale.setScalar(Math.max(1e-4, t.scale))
}

// ── 弯过的卡片（曲线实例打开了「弯曲」） ──

/**
 * 弯的卡片：网格多少列 × 多少行（按这一帧曲线拐了多少定）；sag = 小平面和真的曲面最多差多少（见 facetSag）。
 * 包到模型上的卡片（包裹吸附）也走这一套：hole = 哪几格不画（投不到模型上的，1 = 不画）
 */
type Bent = { nx: number; ny: number; sag: number; hole?: Uint8Array | null; uvEdited?: boolean }

/** 每拐 2.5° 至少切一格；一张卡片最多切这么多格 */
const BEND_STEP = (2.5 * Math.PI) / 180
const BEND_MAX_SPAN = 128
const BEND_MAX_CELLS = 4096

/** 格子里的三角形：1 = 第一个不画、2 = 第二个不画（3 = 整格不画）、4 = 换另一条对角线切（左下—右上 → 右下—左上） */
const CELL_HIDE_FIRST = 1
const CELL_HIDE_SECOND = 2
const CELL_FLIP = 4

/**
 * 一格一格写进索引：order = 按什么顺序画格子（远的先画），null = 原样；
 * hole = 每格怎么画（见 CELL_*，包到模型上的卡片投不到的角那一半不画），不画的三角形写成退化的
 */
function writeCells(index: Uint16Array, nx: number, order: ArrayLike<number> | null, hole?: Uint8Array | null): void {
  const cells = index.length / 6
  for (let n = 0; n < cells; n += 1) {
    const cell = order ? (order[n] as number) : n
    const i = cell % nx
    const j = (cell - i) / nx
    // 左下、右下、右上、左上
    const a = j * (nx + 1) + i
    const b = a + 1
    const c = a + nx + 2
    const d = a + nx + 1
    const k = n * 6
    const mode = hole?.[cell] ?? 0
    // 和 PlaneGeometry 一样从 +Z 看是逆时针（单面显示时正面朝外）
    if (mode & CELL_FLIP) {
      index[k] = a
      index[k + 1] = b
      index[k + 2] = d
      index[k + 3] = b
      index[k + 4] = c
      index[k + 5] = d
    } else {
      index[k] = a
      index[k + 1] = b
      index[k + 2] = c
      index[k + 3] = a
      index[k + 4] = c
      index[k + 5] = d
    }
    if (mode & CELL_HIDE_FIRST) index.fill(a, k, k + 3)
    if (mode & CELL_HIDE_SECOND) index.fill(a, k + 3, k + 6)
  }
}

function bentGeometry(nx: number, ny: number): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry()
  const count = (nx + 1) * (ny + 1)
  const uv = new Float32Array(count * 2)
  for (let j = 0; j <= ny; j += 1) {
    for (let i = 0; i <= nx; i += 1) {
      const k = j * (nx + 1) + i
      uv[k * 2] = i / nx
      uv[k * 2 + 1] = j / ny
    }
  }
  const index = new Uint16Array(nx * ny * 6)
  writeCells(index, nx, null)
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage))
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  geometry.setIndex(new THREE.BufferAttribute(index, 1).setUsage(THREE.DynamicDrawUsage))
  return passGroups(geometry)
}

/** 不再弯了：换回 1×1 的平面网格 */
function unbend(mesh: THREE.Mesh): void {
  delete mesh.userData.wrapSig
  delete mesh.userData.wrapFull
  if (!mesh.userData.bent) return
  mesh.geometry.dispose()
  mesh.geometry = passGroups(new THREE.PlaneGeometry(1, 1))
  mesh.quaternion.identity()
  delete mesh.userData.bent
}

/**
 * 弯卡片的网格是一格格平的小面，弦比真的弧往里差一点（弓高 ≈ 弦长 × 相邻两格的夹角 / 8）。
 * 沿第 0 行、第 0 列量（沿曲线弯的方向一定在其中），返回最大的那个（平面那一层组里的单位）
 */
function facetSag(arr: Float32Array, nx: number, ny: number): number {
  let sag = 0
  const run = (step: number, cells: number): void => {
    for (let k = 1; k < cells; k += 1) {
      const a = (k - 1) * step
      const b = a + step
      const c = b + step
      const ux = (arr[b] as number) - (arr[a] as number)
      const uy = (arr[b + 1] as number) - (arr[a + 1] as number)
      const uz = (arr[b + 2] as number) - (arr[a + 2] as number)
      const vx = (arr[c] as number) - (arr[b] as number)
      const vy = (arr[c + 1] as number) - (arr[b + 1] as number)
      const vz = (arr[c + 2] as number) - (arr[b + 2] as number)
      const lu = Math.hypot(ux, uy, uz)
      const lv = Math.hypot(vx, vy, vz)
      if (lu < 1e-9 || lv < 1e-9) continue
      const angle = Math.acos(Math.min(1, Math.max(-1, (ux * vx + uy * vy + uz * vz) / (lu * lv))))
      sag = Math.max(sag, (Math.max(lu, lv) * angle) / 8)
    }
  }
  run(3, nx)
  run((nx + 1) * 3, ny)
  return sag
}

const bendBasis = new THREE.Matrix4()
const bendX = new THREE.Vector3()
const bendY = new THREE.Vector3()
const bendZ = new THREE.Vector3()

/**
 * 一块矩形（平面自己的坐标里：中心 cx, cy，宽 sw、高 sh，在 z 处）按曲线弯好写进 mesh。
 * 网格切多少格按这块矩形沿曲线跨过的那一段拐了多少定，顶点按 bendPoint 算（实例器坐标，也就是平面那一层组里的坐标）；
 * mesh 自己摆在弯好的中心、朝着中心处的法线 —— 远近排序、景深都按它 —— 顶点存成相对它的坐标
 */
function bendRect(mesh: THREE.Mesh, bend: CurveBend, cx: number, cy: number, sw: number, sh: number, z: number): void {
  delete mesh.userData.wrapSig
  delete mesh.userData.wrapFull
  const L = bend.local
  const x0 = cx - sw / 2
  const y0 = cy - sh / 2
  // u = 沿曲线走的那个坐标（实例局部 X）：四个角上的值定这块矩形跨过曲线的哪一段
  const ux = (L[0] as number) * sw
  const uy = (L[4] as number) * sh
  const u00 = (L[0] as number) * x0 + (L[4] as number) * y0 + (L[8] as number) * z + (L[12] as number)
  const lo = Math.min(u00, u00 + ux, u00 + uy, u00 + ux + uy)
  const hi = Math.max(u00, u00 + ux, u00 + uy, u00 + ux + uy)
  const total = Math.min(BEND_MAX_SPAN, Math.max(1, Math.ceil(curveTurn(bend.path, bend.s0 + lo, bend.s0 + hi) / BEND_STEP)))
  const gx = Math.abs(ux)
  const gy = Math.abs(uy)
  let nx = 1
  let ny = 1
  if (total > 1 && gx + gy > 1e-9) {
    nx = Math.max(1, Math.ceil((total * gx) / (gx + gy)))
    ny = Math.max(1, Math.ceil((total * gy) / (gx + gy)))
    while (nx * ny > BEND_MAX_CELLS) {
      if (nx >= ny) nx = Math.ceil(nx / 2)
      else ny = Math.ceil(ny / 2)
    }
  }
  const info = mesh.userData.bent as Bent | undefined
  // 包裹吸附用过的网格（贴图坐标、索引改过）不接着用
  if (!info || info.nx !== nx || info.ny !== ny || info.uvEdited || info.hole) {
    mesh.geometry.dispose()
    mesh.geometry = bentGeometry(nx, ny)
    mesh.userData.bent = { nx, ny, sag: 0 } satisfies Bent
  }
  const rigid = bendRigid(bend)
  const at = (x: number, y: number): Vec3 => bendPoint(bend, rigid, applyMat4(L, [x, y, z]))
  const c = at(cx, cy)
  const px = at(cx + Math.max(1e-3, sw * 0.01), cy)
  const py = at(cx, cy + Math.max(1e-3, sh * 0.01))
  bendX.set(px[0] - c[0], px[1] - c[1], px[2] - c[2])
  bendY.set(py[0] - c[0], py[1] - c[1], py[2] - c[2])
  bendZ.crossVectors(bendX, bendY)
  if (bendX.lengthSq() < 1e-18 || bendZ.lengthSq() < 1e-18) {
    bendX.set(1, 0, 0)
    bendY.set(0, 1, 0)
    bendZ.set(0, 0, 1)
  } else {
    bendX.normalize()
    bendZ.normalize()
    bendY.crossVectors(bendZ, bendX)
  }
  bendBasis.makeBasis(bendX, bendY, bendZ)
  mesh.quaternion.setFromRotationMatrix(bendBasis)
  mesh.position.set(c[0], c[1], c[2])
  mesh.scale.set(1, 1, 1)
  const position = mesh.geometry.getAttribute('position') as THREE.BufferAttribute
  const arr = position.array as Float32Array
  for (let j = 0; j <= ny; j += 1) {
    for (let i = 0; i <= nx; i += 1) {
      const p = at(x0 + (sw * i) / nx, y0 + (sh * j) / ny)
      const rx = p[0] - c[0]
      const ry = p[1] - c[1]
      const rz = p[2] - c[2]
      const k = (j * (nx + 1) + i) * 3
      arr[k] = rx * bendX.x + ry * bendX.y + rz * bendX.z
      arr[k + 1] = rx * bendY.x + ry * bendY.y + rz * bendY.z
      arr[k + 2] = rx * bendZ.x + ry * bendZ.y + rz * bendZ.z
    }
  }
  ; (mesh.userData.bent as Bent).sag = facetSag(arr, nx, ny)
  position.needsUpdate = true
  mesh.geometry.boundingSphere = null
  mesh.geometry.boundingBox = null
}

/** 这张卡片（投影）的网格和真的曲面最多差多少：弯的按 facetSag，不弯的 0 */
function sagOf(mesh: THREE.Mesh): number {
  return (mesh.userData.bent as Bent | undefined)?.sag ?? 0
}

const sortView = new THREE.Matrix4()

/**
 * 弯的卡片自己会挡自己（它自己的深度要等颜色画完才写，颜色那一遍三角形按索引的先后叠）：每次画之前按每一格到摄像机的远近重排，远的先画。
 * 要在 mesh 和摄像机的世界矩阵更新过之后调；不弯的卡片什么都不做
 */
export function sortBentCard(mesh: THREE.Mesh, camera: THREE.Camera): void {
  const info = mesh.userData.bent as Bent | undefined
  const index = mesh.geometry.getIndex()
  if (!info || !index || info.nx * info.ny < 2) return
  const { nx, ny } = info
  const pos = (mesh.geometry.getAttribute('position') as THREE.BufferAttribute).array as Float32Array
  sortView.multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld)
  const e = sortView.elements
  const cells = nx * ny
  const depth = new Float64Array(cells)
  const order = new Array<number>(cells)
  for (let cell = 0; cell < cells; cell += 1) {
    const i = cell % nx
    const j = (cell - i) / nx
    const a = (j * (nx + 1) + i) * 3
    const b = a + 3
    const c = a + (nx + 2) * 3
    const d = a + (nx + 1) * 3
    const x = ((pos[a] as number) + (pos[b] as number) + (pos[c] as number) + (pos[d] as number)) / 4
    const y = ((pos[a + 1] as number) + (pos[b + 1] as number) + (pos[c + 1] as number) + (pos[d + 1] as number)) / 4
    const z = ((pos[a + 2] as number) + (pos[b + 2] as number) + (pos[c + 2] as number) + (pos[d + 2] as number)) / 4
    // 摄像机坐标里的 z：越负越远
    depth[cell] = (e[2] as number) * x + (e[6] as number) * y + (e[10] as number) * z + (e[14] as number)
    order[cell] = cell
  }
  order.sort((p, q) => (depth[p] as number) - (depth[q] as number) || p - q)
  writeCells(index.array as Uint16Array, nx, order, info.hole)
  index.needsUpdate = true
}

/** 弯的卡片的轮廓（网格外面一圈，mesh 自己的坐标）：3D 视口描边用；不弯返回 null */
export function cardOutline(mesh: THREE.Mesh): Float32Array | null {
  const info = mesh.userData.bent as Bent | undefined
  if (!info) return null
  const { nx, ny } = info
  const pos = (mesh.geometry.getAttribute('position') as THREE.BufferAttribute).array as Float32Array
  const out: number[] = []
  const push = (i: number, j: number): void => {
    const k = (j * (nx + 1) + i) * 3
    out.push(pos[k] as number, pos[k + 1] as number, pos[k + 2] as number)
  }
  for (let i = 0; i < nx; i += 1) push(i, 0)
  for (let j = 0; j < ny; j += 1) push(nx, j)
  for (let i = nx; i > 0; i -= 1) push(i, ny)
  for (let j = ny; j > 0; j -= 1) push(0, j)
  return Float32Array.from(out)
}

const moveMat = new THREE.Matrix4()
const moveAcc = new THREE.Matrix4()
const moveBack = new THREE.Matrix4()
const moveQuat = new THREE.Quaternion()
const moveEuler = new THREE.Euler()
const movePos = new THREE.Vector3()
const moveScale = new THREE.Vector3()

/**
 * 平面分割挪过的块（plane.moves）：网格（卡片 / 投影面片）自己的摆放外面再套上这几次挪动。
 * 挪动在平面那一层组的坐标里（原点是锚点，像素 = 毫米，Y 朝上）：绕形状中心缩放、转，再平移；最后切的那次最先套。
 * 弯过的平面不挪（调用方只在不弯时调）
 */
function applyMoves(object: THREE.Object3D, plane: PlaneDesc, w: number, h: number): void {
  const moves = plane.moves
  if (!moves?.length) return
  moveAcc.compose(object.position, object.quaternion, object.scale)
  for (let i = moves.length - 1; i >= 0; i -= 1) {
    const move = moves[i] as PieceMove
    const px = -plane.anchor[0] * w + move.pivot[0]
    const py = -plane.anchor[1] * h + move.pivot[1]
    moveEuler.set(move.rotation[0] * DEG, move.rotation[1] * DEG, move.rotation[2] * DEG, 'YXZ')
    moveQuat.setFromEuler(moveEuler)
    const s = Math.max(1e-4, move.scale)
    // 挪动 = 平移到（中心 + 位移）· 转 · 缩放 · 把中心移回原点
    moveMat.compose(movePos.set(px + move.offset[0], py + move.offset[1], move.offset[2]), moveQuat, moveScale.set(s, s, s))
    moveMat.multiply(moveBack.makeTranslation(-px, -py, 0))
    moveAcc.premultiply(moveMat)
  }
  moveAcc.decompose(object.position, object.quaternion, object.scale)
}

// ── 包到模型表面上的卡片（包裹吸附，PlaneDesc.wrap） ──

/** 一张包裹的卡片最多切这么多格（索引是 Uint16：129 × 129 个顶点以内） */
const WRAP_MAX_CELLS = 16384

/** 模型网格建好的表面（按几何体缓存：模型缓存里的几何体是共用的、不会改，重新读文件会换一个新的） */
const surfaces = new WeakMap<THREE.BufferGeometry, Surface | null>()
const geometryIds = new WeakMap<THREE.BufferGeometry, number>()
let nextGeometryId = 1

function geometryId(geometry: THREE.BufferGeometry): number {
  let id = geometryIds.get(geometry)
  if (!id) {
    id = nextGeometryId
    nextGeometryId += 1
    geometryIds.set(geometry, id)
  }
  return id
}

/** 模型网格的表面（顶点抄出来、只取这一块的 drawRange）；没有三角形返回 null */
function surfaceOf(geometry: THREE.BufferGeometry): Surface | null {
  if (surfaces.has(geometry)) return surfaces.get(geometry) ?? null
  const attr = geometry.getAttribute('position') as THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined
  let surface: Surface | null = null
  if (attr && attr.count > 0) {
    const pos = new Float32Array(attr.count * 3)
    for (let i = 0; i < attr.count; i += 1) {
      pos[i * 3] = attr.getX(i)
      pos[i * 3 + 1] = attr.getY(i)
      pos[i * 3 + 2] = attr.getZ(i)
    }
    const index = geometry.getIndex()
    let idx: Uint32Array | null = null
    if (index) {
      idx = new Uint32Array(index.count)
      for (let i = 0; i < index.count; i += 1) idx[i] = index.getX(i)
    }
    const t0 = performance.now()
    surface = buildSurface(pos, idx, geometry.drawRange.start, geometry.drawRange.count)
    const ms = performance.now() - t0
    if (ms > 50) previewLog.info('scene3d', '包裹吸附：模型表面建好了', { 三角形: surface?.count ?? 0, 毫秒: Math.round(ms) })
  }
  surfaces.set(geometry, surface)
  return surface
}

/** 平面分割挪过的块：套在平面自己坐标里的那几次挪动合成一个矩阵（和 applyMoves 一样，最后切的那次最先套）；没挪返回 null */
function movesMatrix(plane: PlaneDesc, w: number, h: number): number[] | null {
  const moves = plane.moves
  if (!moves?.length) return null
  moveAcc.identity()
  for (let i = moves.length - 1; i >= 0; i -= 1) {
    const move = moves[i] as PieceMove
    const px = -plane.anchor[0] * w + move.pivot[0]
    const py = -plane.anchor[1] * h + move.pivot[1]
    moveEuler.set(move.rotation[0] * DEG, move.rotation[1] * DEG, move.rotation[2] * DEG, 'YXZ')
    moveQuat.setFromEuler(moveEuler)
    const s = Math.max(1e-4, move.scale)
    moveMat.compose(movePos.set(px + move.offset[0], py + move.offset[1], move.offset[2]), moveQuat, moveScale.set(s, s, s))
    moveMat.multiply(moveBack.makeTranslation(-px, -py, 0))
    moveAcc.premultiply(moveMat)
  }
  return moveAcc.elements.slice()
}

const mapPoint = (m: readonly number[], x: number, y: number, z: number, out: Float64Array | Float32Array, k: number): void => {
  out[k] = (m[0] as number) * x + (m[4] as number) * y + (m[8] as number) * z + (m[12] as number)
  out[k + 1] = (m[1] as number) * x + (m[5] as number) * y + (m[9] as number) * z + (m[13] as number)
  out[k + 2] = (m[2] as number) * x + (m[6] as number) * y + (m[10] as number) * z + (m[14] as number)
}

/** 网格每一行、每一列量一遍小平面和曲面差多少（见 facetSag），碰到没包上的顶点那一段不算 */
function wrapSag(arr: Float32Array, nx: number, ny: number, miss: Uint8Array | null): number {
  let sag = 0
  const at = (i: number, j: number): number => (j * (nx + 1) + i) * 3
  const segment = (a: number, b: number, c: number): void => {
    if (miss && (miss[a / 3] || miss[b / 3] || miss[c / 3])) return
    const ux = (arr[b] as number) - (arr[a] as number)
    const uy = (arr[b + 1] as number) - (arr[a + 1] as number)
    const uz = (arr[b + 2] as number) - (arr[a + 2] as number)
    const vx = (arr[c] as number) - (arr[b] as number)
    const vy = (arr[c + 1] as number) - (arr[b + 1] as number)
    const vz = (arr[c + 2] as number) - (arr[b + 2] as number)
    const lu = Math.hypot(ux, uy, uz)
    const lv = Math.hypot(vx, vy, vz)
    if (lu < 1e-9 || lv < 1e-9) return
    const angle = Math.acos(Math.min(1, Math.max(-1, (ux * vx + uy * vy + uz * vz) / (lu * lv))))
    sag = Math.max(sag, (Math.max(lu, lv) * angle) / 8)
  }
  for (let j = 0; j <= ny; j += 1) for (let i = 1; i < nx; i += 1) segment(at(i - 1, j), at(i, j), at(i + 1, j))
  for (let i = 0; i <= nx; i += 1) for (let j = 1; j < ny; j += 1) segment(at(i, j - 1), at(i, j), at(i, j + 1))
  return sag
}

const UNIT_SCALE: number[] = [MODEL_UNIT_MM, 0, 0, 0, 0, MODEL_UNIT_MM, 0, 0, 0, 0, MODEL_UNIT_MM, 0, 0, 0, 0, 1]

/** 包好的网格（包上去 100%，包裹节点坐标）：points = 原位置，out = 包好的位置，hit = 包上没有，uv = 挪过顶点以后的贴图坐标（没挪 null） */
type WrapFull = { key: string; points: Float64Array; out: Float64Array; hit: Uint8Array; uv: Float32Array | null }

/** 网格原本的贴图坐标（和 bentGeometry 一样） */
function gridUv(uv: Float32Array, nx: number, ny: number): void {
  for (let j = 0; j <= ny; j += 1) {
    for (let i = 0; i <= nx; i += 1) {
      const k = j * (nx + 1) + i
      uv[k * 2] = i / nx
      uv[k * 2 + 1] = j / ny
    }
  }
}

/** 轮廓上找交界点时二分几次（一格的 1/64） */
const EDGE_STEPS = 6

/**
 * 投射时投不到的顶点、挨着投得到的（上下左右有包上的）：沿着往那几个邻居的方向二分，找到模型轮廓的那一点，顶点挪过去（平面上的位置、
 * 包好的位置、贴图坐标一起挪），算作包上了 —— 边缘就顺着模型的轮廓，不是一格一格的锯齿。改 points / out / hit，返回新的贴图坐标（没挪返回 null）
 */
function refineWrapEdge(g: {
  nx: number
  ny: number
  x0: number
  y0: number
  sw: number
  sh: number
  local: readonly number[]
  normal: Vec3
  targets: readonly WrapSurface[]
  opts: Parameters<typeof wrapPoints>[3]
  points: Float64Array
  out: Float64Array
  hit: Uint8Array
}): Float32Array | null {
  const { nx, ny, x0, y0, sw, sh, local, normal, targets, opts, points, out, hit } = g
  const at = (i: number, j: number): number => j * (nx + 1) + i
  const px = (i: number): number => x0 + (sw * i) / nx
  const py = (j: number): number => y0 + (sh * j) / ny
  // 每个要挪的顶点：从哪（没包上的原位置，平面坐标）往哪（包得上的那一点）找，那一点包好的位置
  // fallback = 平均点包不上时退回的那个邻居
  type Edge = { v: number; fx: number; fy: number; tx: number; ty: number; lo: number; hi: number; wx: number; wy: number; wz: number; fallback: number }
  const edges: Edge[] = []
  const averaged: Edge[] = []
  for (let j = 0; j <= ny; j += 1) {
    for (let i = 0; i <= nx; i += 1) {
      const v = at(i, j)
      if (hit[v]) continue
      let sx = 0
      let sy = 0
      let n = 0
      let first = -1
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const ii = i + di
        const jj = j + dj
        if (ii < 0 || jj < 0 || ii > nx || jj > ny || !hit[at(ii, jj)]) continue
        sx += px(ii)
        sy += py(jj)
        n += 1
        if (first < 0) first = at(ii, jj)
      }
      if (!n) continue
      const edge: Edge = { v, fx: px(i), fy: py(j), tx: sx / n, ty: sy / n, lo: 0, hi: 1, wx: 0, wy: 0, wz: 0, fallback: first }
      if (n === 1) {
        edge.wx = out[first * 3] as number
        edge.wy = out[first * 3 + 1] as number
        edge.wz = out[first * 3 + 2] as number
      } else {
        // 好几个邻居：往它们的平均位置找（平均点包不上 —— 邻居在两边、中间是空的 —— 时退回第一个邻居）
        averaged.push(edge)
      }
      edges.push(edge)
    }
  }
  if (!edges.length) return null
  const query = (list: Edge[], t: (e: Edge) => number): { out: Float64Array; hit: Uint8Array } => {
    const q = new Float64Array(list.length * 3)
    list.forEach((e, k) => {
      const s = t(e)
      mapPoint(local, e.fx + (e.tx - e.fx) * s, e.fy + (e.ty - e.fy) * s, 0, q, k * 3)
    })
    return wrapPoints(q, normal, targets, opts)
  }
  if (averaged.length) {
    const res = query(averaged, () => 1)
    averaged.forEach((e, k) => {
      if (res.hit[k]) {
        e.wx = res.out[k * 3] as number
        e.wy = res.out[k * 3 + 1] as number
        e.wz = res.out[k * 3 + 2] as number
        return
      }
      const f = e.fallback
      const fi = f % (nx + 1)
      const fj = (f - fi) / (nx + 1)
      e.tx = px(fi)
      e.ty = py(fj)
      e.wx = out[f * 3] as number
      e.wy = out[f * 3 + 1] as number
      e.wz = out[f * 3 + 2] as number
    })
  }
  for (let step = 0; step < EDGE_STEPS; step += 1) {
    const res = query(edges, (e) => (e.lo + e.hi) / 2)
    edges.forEach((e, k) => {
      const mid = (e.lo + e.hi) / 2
      if (res.hit[k]) {
        e.hi = mid
        e.wx = res.out[k * 3] as number
        e.wy = res.out[k * 3 + 1] as number
        e.wz = res.out[k * 3 + 2] as number
      } else e.lo = mid
    })
  }
  const uv = new Float32Array((nx + 1) * (ny + 1) * 2)
  gridUv(uv, nx, ny)
  for (const e of edges) {
    const x = e.fx + (e.tx - e.fx) * e.hi
    const y = e.fy + (e.ty - e.fy) * e.hi
    mapPoint(local, x, y, 0, points, e.v * 3)
    out[e.v * 3] = e.wx
    out[e.v * 3 + 1] = e.wy
    out[e.v * 3 + 2] = e.wz
    hit[e.v] = 1
    uv[e.v * 2] = (x - x0) / sw
    uv[e.v * 2 + 1] = (y - y0) / sh
  }
  return uv
}
const round4 = (v: number): string => (Math.round(v * 1e4) / 1e4).toString()

/**
 * 一块矩形（平面自己的坐标里：中心 cx, cy，宽 sw、高 sh）切成网格、每个顶点包到模型表面上写进 mesh。
 * shift = 在「离表面」上再加多少（投影面片用负数，贴得比卡片更近）。
 * 顶点存成相对 mesh 的坐标，mesh 摆在包好的那些顶点的中心（远近排序按它）。参数、模型、摆放都没变就不重算。
 * 模型还没读好（或者没有三角形）返回 false：调用方按平的画
 */
function wrapRect(mesh: THREE.Mesh, plane: PlaneDesc, cx: number, cy: number, sw: number, sh: number, shift: number, w: number, h: number): boolean {
  const wrap = plane.wrap
  if (!wrap || wrap.amount <= 0) return false
  const targets: WrapSurface[] = []
  const sig: string[] = []
  for (const target of wrap.targets) {
    const asset = modelAsset(target.file)
    const part = asset ? modelPart(asset, target.part) : null
    const surface = part ? surfaceOf(part.geometry) : null
    if (!part || !surface) continue
    const matrix = mulMat4(target.matrix, UNIT_SCALE)
    const inverse = invertMat4(matrix)
    if (!inverse) continue
    targets.push({ surface, matrix, inverse })
    sig.push(`${geometryId(part.geometry)}:${matrix.map(round4).join(',')}`)
  }
  if (!targets.length) return false
  // 平面自己的坐标 → 包裹节点的坐标（外面套着的组、平面自己的位置 / 旋转 / 缩放）
  const toWrap = mulMat4(wrap.toWrap, objectMatrix(plane))
  const back = invertMat4(toWrap)
  if (!back) return false
  const moves = movesMatrix(plane, w, h)
  const local = moves ? mulMat4(toWrap, moves) : toWrap
  const offset = wrap.offset + shift
  sig.push(local.map(round4).join(','), [cx, cy, sw, sh, offset, wrap.detail].map(round4).join(','), wrap.mode, wrap.direction, wrap.miss)
  const baseKey = sig.join('|')
  const key = `${baseKey}|${round4(wrap.amount)}`
  if (mesh.userData.wrapSig === key && mesh.userData.bent) return true
  // 长的那边切 detail 格，短的按比例（格子接近正方形）
  const long = Math.max(sw, sh, 1e-6)
  let nx = Math.max(1, Math.round((wrap.detail * sw) / long))
  let ny = Math.max(1, Math.round((wrap.detail * sh) / long))
  while (nx * ny > WRAP_MAX_CELLS) {
    nx = Math.max(1, Math.floor(nx * 0.9))
    ny = Math.max(1, Math.floor(ny * 0.9))
  }
  const count = (nx + 1) * (ny + 1)
  // 包到表面上（包上去 100%）的结果按「除了包上去多少」的签名缓存：只是「包上去」在动画（吸上去的过程）时每帧只插值，不重新求交
  let full = mesh.userData.wrapFull as WrapFull | undefined
  if (!full || full.key !== baseKey || full.hit.length !== count) {
    const x0 = cx - sw / 2
    const y0 = cy - sh / 2
    const points = new Float64Array(count * 3)
    for (let j = 0; j <= ny; j += 1) {
      for (let i = 0; i <= nx; i += 1) mapPoint(local, x0 + (sw * i) / nx, y0 + (sh * j) / ny, 0, points, (j * (nx + 1) + i) * 3)
    }
    // 平面正面的朝向（包裹节点坐标里）
    const fx = local[8] as number
    const fy = local[9] as number
    const fz = local[10] as number
    const flen = Math.hypot(fx, fy, fz) || 1
    const normal: Vec3 = [fx / flen, fy / flen, fz / flen]
    const opts = { mode: wrap.mode, direction: wrap.direction, offset, amount: 1 }
    const res = wrapPoints(points, normal, targets, opts)
    // 投不到的藏起来时，边上那一圈顶点挪到模型的轮廓上（不然边缘是一格一格的锯齿）
    const uv = wrap.mode === 'project' && wrap.miss === 'hide' ? refineWrapEdge({ nx, ny, x0, y0, sw, sh, local, normal, targets, opts, points, out: res.out, hit: res.hit }) : null
    full = { key: baseKey, points, out: res.out, hit: res.hit, uv }
    mesh.userData.wrapFull = full
  }
  const hit = full.hit
  const out = new Float64Array(count * 3)
  for (let k = 0; k < count * 3; k += 1) {
    const p = full.points[k] as number
    out[k] = p + ((full.out[k] as number) - p) * wrap.amount
  }
  // 投不到模型上的格子（四个角有一个没碰到）：藏起来，或者留在原地（那几个顶点不动）
  let miss: Uint8Array | null = null
  let hole: Uint8Array | null = null
  let hits = 0
  for (let v = 0; v < count; v += 1) hits += hit[v] as number
  if (hits < count) {
    miss = new Uint8Array(count)
    for (let v = 0; v < count; v += 1) miss[v] = hit[v] ? 0 : 1
    if (wrap.miss === 'hide') {
      // 一格四个角（左下 a、右下 b、右上 c、左上 d）：只有一个角没包上 → 换条对角线、画另外三个角那一半；两个以上 → 整格不画
      hole = new Uint8Array(nx * ny)
      for (let j = 0; j < ny; j += 1) {
        for (let i = 0; i < nx; i += 1) {
          const a = j * (nx + 1) + i
          const ma = miss[a] as number
          const mb = miss[a + 1] as number
          const mc = miss[a + nx + 2] as number
          const md = miss[a + nx + 1] as number
          const n = ma + mb + mc + md
          hole[j * nx + i] =
            n === 0
              ? 0
              : n > 1
                ? CELL_HIDE_FIRST | CELL_HIDE_SECOND
                : ma
                  ? CELL_FLIP | CELL_HIDE_FIRST
                  : mb
                    ? CELL_HIDE_FIRST
                    : mc
                      ? CELL_FLIP | CELL_HIDE_SECOND
                      : CELL_HIDE_SECOND
        }
      }
    }
  }
  const info = mesh.userData.bent as Bent | undefined
  if (!info || info.nx !== nx || info.ny !== ny) {
    mesh.geometry.dispose()
    mesh.geometry = bentGeometry(nx, ny)
  }
  // 换回平面自己的坐标，再相对中心（包上的顶点的平均位置）存
  const plain = new Float64Array(count * 3)
  let sx = 0
  let sy = 0
  let sz = 0
  let used = 0
  for (let v = 0; v < count; v += 1) {
    mapPoint(back, out[v * 3] as number, out[v * 3 + 1] as number, out[v * 3 + 2] as number, plain, v * 3)
    if (hole && miss?.[v]) continue
    sx += plain[v * 3] as number
    sy += plain[v * 3 + 1] as number
    sz += plain[v * 3 + 2] as number
    used += 1
  }
  const c: Vec3 = used ? [sx / used, sy / used, sz / used] : [cx, cy, 0]
  mesh.position.set(c[0], c[1], c[2])
  mesh.quaternion.identity()
  mesh.scale.set(1, 1, 1)
  const position = mesh.geometry.getAttribute('position') as THREE.BufferAttribute
  const arr = position.array as Float32Array
  for (let v = 0; v < count; v += 1) {
    arr[v * 3] = (plain[v * 3] as number) - c[0]
    arr[v * 3 + 1] = (plain[v * 3 + 1] as number) - c[1]
    arr[v * 3 + 2] = (plain[v * 3 + 2] as number) - c[2]
  }
  position.needsUpdate = true
  // 挪到轮廓上的顶点：贴图坐标跟着挪（图不拉伸）；上一次挪过、这次没有的换回原样
  const uvAttr = mesh.geometry.getAttribute('uv') as THREE.BufferAttribute
  const uvArr = uvAttr.array as Float32Array
  if (full.uv) {
    uvArr.set(full.uv)
    uvAttr.needsUpdate = true
  } else if ((mesh.userData.bent as Bent | undefined)?.uvEdited) {
    gridUv(uvArr, nx, ny)
    uvAttr.needsUpdate = true
  }
  const index = mesh.geometry.getIndex()
  if (index) {
    writeCells(index.array as Uint16Array, nx, null, hole)
    index.needsUpdate = true
  }
  mesh.userData.bent = { nx, ny, sag: wrapSag(arr, nx, ny, miss), hole, uvEdited: Boolean(full.uv) } satisfies Bent
  mesh.userData.wrapSig = key
  mesh.userData.wrapHits = hits
  mesh.geometry.boundingSphere = null
  mesh.geometry.boundingBox = null
  return true
}

/**
 * 卡片网格：按图的像素数缩放（原大时和 2D 像素对齐）、按锚点偏移；材质的圆角、不透明度、单双面。
 * w / h = 这张图的像素尺寸。弯过的平面（plane.bend）换成按曲线弯好的网格，包裹吸附的（plane.wrap）换成包到模型上的网格。
 */
export function placeCard(mesh: THREE.Mesh, material: THREE.ShaderMaterial, plane: PlaneDesc, w: number, h: number): void {
  if (plane.bend) bendRect(mesh, plane.bend, -plane.anchor[0] * w, -plane.anchor[1] * h, w, h, 0)
  else if (plane.wrap && wrapRect(mesh, plane, -plane.anchor[0] * w, -plane.anchor[1] * h, w, h, 0, w, h)) {
    // 包好了（网格、摆放都在 wrapRect 里）
  } else {
    unbend(mesh)
    mesh.scale.set(w, h, 1)
    mesh.position.set(-plane.anchor[0] * w, -plane.anchor[1] * h, 0)
    mesh.quaternion.identity()
    applyMoves(mesh, plane, w, h)
  }
  material.uniforms.opacity.value = plane.opacity
    ; (material.uniforms.size.value as THREE.Vector2).set(w, h)
  material.uniforms.radius.value = Math.min(plane.radius, w / 2, h / 2)
  material.uniforms.depthSag.value = sagOf(mesh)
  material.side = plane.doubleSided ? THREE.DoubleSide : THREE.FrontSide
  // 跟随摄像机的平面不参与深度：当背景的永远垫在最底下、当前景的永远盖在最上面（只靠画的先后）
  material.depthTest = !plane.followCamera
  const depth = depthPassOf(mesh)
  if (depth) {
    depth.side = material.side
    depth.visible = !plane.followCamera
  }
}

/** 投影面片：比卡片每边大 shadowPad，按偏移挪开，退到卡片背后 distance 毫米 */
export function placeShadow(mesh: THREE.Mesh, material: THREE.ShaderMaterial, plane: PlaneDesc, w: number, h: number): void {
  const shadow = plane.shadow
  if (!shadow) return
  const pad = shadowPad(shadow.blur)
  const cx = -plane.anchor[0] * w + shadow.offset[0]
  const cy = -plane.anchor[1] * h - shadow.offset[1]
  if (plane.bend) bendRect(mesh, plane.bend, cx, cy, w + pad * 2, h + pad * 2, -shadow.distance)
  else if (plane.wrap && wrapRect(mesh, plane, cx, cy, w + pad * 2, h + pad * 2, -plane.wrap.offset / 2, w, h)) {
    // 包到模型上的卡片：投影也包上去，贴得比卡片近一半（在卡片和模型表面中间）
  } else {
    unbend(mesh)
    mesh.scale.set(w + pad * 2, h + pad * 2, 1)
    mesh.position.set(cx, cy, -shadow.distance)
    mesh.quaternion.identity()
    applyMoves(mesh, plane, w, h)
  }
  ; (material.uniforms.color.value as THREE.Color).set(shadow.color)
  material.uniforms.opacity.value = shadow.opacity * plane.opacity
  material.uniforms.depthSag.value = sagOf(mesh)
  material.depthTest = !plane.followCamera
}

type ShadowObjects = { mesh: THREE.Mesh; material: THREE.ShaderMaterial; texture: THREE.Texture }
type CardObjects = {
  kind: 'plane'
  group: THREE.Group
  mesh: THREE.Mesh
  material: THREE.ShaderMaterial
  texture: THREE.Texture
  shadow: ShadowObjects | null
}
type GroupObjects = { kind: 'group'; group: THREE.Group }
type Entry = CardObjects | GroupObjects | ModelView | LightView
/**
 * anchor：摆成这一帧摄像机的姿态，跟随摄像机的平面挂在它下面。
 * lit：场景里有模型、灯光、天气大气、云时才建（环境光照、太阳光、天空、雨雪，见 lighting.ts）
 */
type SceneCache = { scene: THREE.Scene; anchor: THREE.Group; entries: Map<string, Entry>; lit: LitRig | null }

/** 2D 图像处理用的一遍全屏着色（抠像）：一张图进、一张图出，借用同一个渲染器 */
type ImagePass = { scene: THREE.Scene; material: THREE.ShaderMaterial; texture: THREE.Texture }

type Host = {
  canvas: HTMLCanvasElement
  renderer: THREE.WebGLRenderer
  camera: THREE.PerspectiveCamera
  dof: LayerDof | null
  scenes: Map<string, SceneCache>
  passes: Map<string, ImagePass>
  /** 有模型时先画进 4 倍多重采样的画布（模型的边不锯齿），再拷到渲染器自己的画布上 */
  msaa: THREE.WebGLRenderTarget | null
  copy: { scene: THREE.Scene; material: THREE.ShaderMaterial } | null
  lost: boolean
}

let host: Host | null = null
let failedAt = 0

function createHost(): Host | null {
  // 建失败（没有 WebGL2、上下文用完）后 5 秒内不再试，免得每帧都去撞
  if (failedAt && performance.now() - failedAt < 5000) return null
  try {
    const canvas = document.createElement('canvas')
    const renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: false,
      premultipliedAlpha: true,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance'
    })
    renderer.setPixelRatio(1)
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace
    renderer.toneMapping = THREE.NoToneMapping
    // 模型的投影（灯光、太阳光打开了「投影」）；没有投射投影的灯时 three 不会画阴影贴图
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    const created: Host = {
      canvas,
      renderer,
      camera: new THREE.PerspectiveCamera(),
      dof: null,
      scenes: new Map(),
      passes: new Map(),
      msaa: null,
      copy: null,
      lost: false
    }
    canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault()
      created.lost = true
      previewLog.error('scene3d', '3D 渲染的 WebGL 上下文丢了，下一帧重建', undefined, {})
    })
    const gl = renderer.getContext()
    previewLog.info('scene3d', '已建 3D 渲染器', { 最大贴图: renderer.capabilities.maxTextureSize, 深度位数: gl.getParameter(gl.DEPTH_BITS) })
    return created
  } catch (error) {
    failedAt = performance.now()
    previewLog.error('scene3d', '建不了 3D 渲染器（没有 WebGL2 或上下文用完了）', error, {})
    return null
  }
}

function disposeHost(): void {
  if (!host) return
  for (const cache of host.scenes.values()) disposeCache(cache)
  host.scenes.clear()
  for (const pass of host.passes.values()) {
    pass.texture.dispose()
    pass.material.dispose()
    for (const child of pass.scene.children) (child as THREE.Mesh).geometry?.dispose()
  }
  host.passes.clear()
  host.dof?.dispose()
  host.msaa?.dispose()
  if (host.copy) {
    host.copy.material.dispose()
    for (const child of host.copy.scene.children) (child as THREE.Mesh).geometry?.dispose()
  }
  host.renderer.dispose()
  host = null
}

function activeHost(): Host | null {
  if (host?.lost) disposeHost()
  if (!host) host = createHost()
  return host
}

function makeCard(): CardObjects {
  const texture = makeLayerTexture()
  const material = makeCardMaterial(texture)
  const mesh = makeCardMesh(material)
  const group = new THREE.Group()
  group.rotation.order = 'YXZ'
  group.add(mesh)
  return { kind: 'plane', group, mesh, material, texture, shadow: null }
}

function makeShadow(card: CardObjects): ShadowObjects {
  const texture = makeLayerTexture()
  const material = makeShadowMaterial(texture)
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material)
  mesh.frustumCulled = false
  card.group.add(mesh)
  return { mesh, material, texture }
}

function disposeEntry(entry: Entry): void {
  if (entry.kind === 'model') {
    disposeModelView(entry)
    return
  }
  if (entry.kind === 'light') {
    disposeLightView(entry)
    return
  }
  entry.group.removeFromParent()
  if (entry.kind !== 'plane') return
  entry.texture.dispose()
  disposeCardMesh(entry.mesh)
  if (entry.shadow) {
    entry.shadow.texture.dispose()
    entry.shadow.material.dispose()
    entry.shadow.mesh.geometry.dispose()
  }
}

function disposeCache(cache: SceneCache): void {
  for (const entry of cache.entries.values()) disposeEntry(entry)
  cache.entries.clear()
  cache.lit?.dispose()
  cache.lit = null
}

/** 场景里有没有要受光部分管的东西（模型、灯、天空、云） */
function needsLit(desc: SceneDesc): boolean {
  if (desc.atmosphere || desc.studio || desc.clouds?.length) return true
  if (desc.render?.toon?.on && desc.render.toon.sky) return true
  const walk = (objects: readonly SceneObject[]): boolean =>
    objects.some((object) => object.kind === 'model' || object.kind === 'light' || (object.kind === 'group' && walk(object.children)))
  return walk(desc.objects)
}

function poseCamera(camera: THREE.PerspectiveCamera, desc: CameraDesc, width: number, height: number): void {
  // 竖直视角由焦距和底片宽度定：tan(半角) = (高/2) / (焦距 / 36 × 宽)
  camera.fov = (2 * Math.atan(height / 2 / ((desc.focalMm / SENSOR_WIDTH_MM) * width))) / DEG
  camera.aspect = width / height
  camera.near = 1
  camera.far = 1e6
  camera.position.set(...desc.position)
  if (desc.target) {
    camera.up.set(0, 1, 0)
    camera.lookAt(...desc.target)
  } else {
    const r = desc.rotation ?? [0, 0, 0]
    camera.rotation.set(r[0] * DEG, r[1] * DEG, r[2] * DEG, 'YXZ')
  }
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld(true)
}

type Drawn = { card: CardObjects; seq: number; shadowed: boolean; distance: number; follow: PlaneDesc['followCamera'] }

/**
 * 把场景描述同步到这个渲染3D 自己的 three 场景里（对象按 key 复用，没了的一起删）。
 * camera 要先摆好（poseCamera）：跟随摄像机的平面挂在摆成摄像机姿态的 anchor 下面。
 */
function syncScene(
  h: Host,
  key: string,
  desc: SceneDesc,
  images: Map<string, HTMLCanvasElement>,
  shadows: Map<string, HTMLCanvasElement>,
  camera: THREE.PerspectiveCamera
): { cache: SceneCache; drawn: Drawn[]; models: ModelView[]; lights: LightView[] } {
  let cache = h.scenes.get(key)
  if (!cache) {
    const scene = new THREE.Scene()
    const anchor = new THREE.Group()
    scene.add(anchor)
    cache = { scene, anchor, entries: new Map(), lit: null }
    h.scenes.set(key, cache)
  }
  if (!cache.lit && needsLit(desc)) cache.lit = new LitRig(h.renderer, cache.scene)
  const lit = cache.lit
  cache.anchor.position.copy(camera.position)
  cache.anchor.quaternion.copy(camera.quaternion)
  const entries = cache.entries
  const live = new Set<string>()
  const drawn: Drawn[] = []
  const models: ModelView[] = []
  const lights: LightView[] = []
  const visit = (objects: readonly SceneObject[], parent: THREE.Object3D): void => {
    for (const object of objects) {
      if (live.has(object.key)) continue
      if (object.kind === 'group') {
        let entry = entries.get(object.key)
        if (entry?.kind !== 'group') {
          if (entry) disposeEntry(entry)
          const group = new THREE.Group()
          group.rotation.order = 'YXZ'
          entry = { kind: 'group', group }
          entries.set(object.key, entry)
        }
        live.add(object.key)
        if (entry.group.parent !== parent) parent.add(entry.group)
        setModelTransform(entry.group, object)
        visit(object.children, entry.group)
        continue
      }
      if (object.kind === 'model') {
        if (!lit) continue
        let entry = entries.get(object.key)
        if (entry?.kind !== 'model') {
          if (entry) disposeEntry(entry)
          entry = makeModelView(lit.uniforms)
          entries.set(object.key, entry)
        }
        live.add(object.key)
        if (entry.group.parent !== parent) parent.add(entry.group)
        syncModelView(entry, object, images, true)
        models.push(entry)
        continue
      }
      if (object.kind === 'light') {
        if (!lit) continue
        let entry = entries.get(object.key)
        if (entry?.kind !== 'light' || entry.lightKind !== object.light) {
          if (entry) disposeEntry(entry)
          entry = makeLightView(object.light)
          entries.set(object.key, entry)
        }
        live.add(object.key)
        if (entry.group.parent !== parent) parent.add(entry.group)
        syncLightView(entry, object)
        lights.push(entry)
        continue
      }
      const image = images.get(object.image.nodeId)
      if (!image || !image.width || !image.height) continue
      let entry = entries.get(object.key)
      if (entry?.kind !== 'plane') {
        if (entry) disposeEntry(entry)
        entry = makeCard()
        entries.set(object.key, entry)
      }
      live.add(object.key)
      // 跟随摄像机的平面不管套在哪个组里，都挂在摄像机上（它的位置是摄像机坐标里的）
      const at = object.followCamera ? cache.anchor : parent
      if (entry.group.parent !== at) at.add(entry.group)
      setObjectTransform(entry.group, object)
      placeCard(entry.mesh, entry.material, object, image.width, image.height)
      setTextureImage(entry.texture, image)
      const shadowKey = shadowKeyOf(object)
      const shadowImage = shadowKey ? shadows.get(shadowKey) : undefined
      const shadowed = Boolean(shadowImage && object.shadow && object.shadow.opacity > 0 && object.opacity > 0)
      if (shadowed && shadowImage) {
        entry.shadow ??= makeShadow(entry)
        placeShadow(entry.shadow.mesh, entry.shadow.material, object, image.width, image.height)
        setTextureImage(entry.shadow.texture, shadowImage)
        entry.shadow.mesh.visible = true
      } else if (entry.shadow) {
        // 关掉的投影必须藏起来：景深逐个面片画的时候，不在名单里的可见面片会被每一遍都画进去
        entry.shadow.mesh.visible = false
      }
      drawn.push({ card: entry, seq: object.seq, shadowed, distance: 0, follow: object.followCamera })
    }
  }
  visit(desc.objects, cache.scene)
  for (const [id, entry] of [...entries]) {
    if (live.has(id)) continue
    disposeEntry(entry)
    entries.delete(id)
  }
  cache.scene.updateMatrixWorld(true)
  if (lit) {
    // 雾也盖住平面（天气大气里打开的）：卡片自己的着色器按距离蒙一层
    const fog = lit.cardFog.density > 0 ? lit.cardFog : null
    for (const item of drawn) setCardFog(item.card.material, fog)
  }
  return { cache, drawn, models, lights }
}

/** 模型的中心（世界坐标）和到摄像机的远近：排先后、景深分层用 */
function modelCenter(view: ModelView, camera: THREE.Camera): { center: THREE.Vector3; distance: number } {
  const geometry = view.mesh.geometry
  if (!geometry.boundingSphere && geometry.attributes.position) geometry.computeBoundingSphere()
  const center = (geometry.boundingSphere?.center.clone() ?? new THREE.Vector3()).applyMatrix4(view.mesh.matrixWorld)
  const distance = -center.clone().applyMatrix4(camera.matrixWorldInverse).z
  return { center, distance }
}

const scratch = new THREE.Vector3()

/** 画的先后分三段：跟随摄像机的背景 → 场景里的东西 → 跟随摄像机的前景 */
export function followRank(follow: PlaneDesc['followCamera']): number {
  return follow === 'back' ? 0 : follow === 'front' ? 2 : 1
}

/**
 * 排好画的顺序：跟随摄像机的背景（plates）最先画、彼此按 seq；其余（layers）由远到近，投影紧挨在它的卡片前面，
 * 距离一样（差不到 0.01 毫米）按 seq，上面的后画；跟随摄像机的前景（overlays）最后画、彼此按 seq。renderOrder 照这个顺序编号。
 */
function sortForDraw(
  drawn: Drawn[],
  models: readonly ModelView[],
  camera: THREE.PerspectiveCamera
): { plates: THREE.Mesh[]; layers: DofLayer[]; overlays: THREE.Mesh[] } {
  for (const item of drawn) {
    scratch.setFromMatrixPosition(item.card.mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse)
    item.distance = -scratch.z
  }
  type Item = { drawn: Drawn; model?: undefined; distance: number; seq: number } | { drawn?: undefined; model: ModelView; center: THREE.Vector3; distance: number; seq: number }
  const items: Item[] = drawn.map((item) => ({ drawn: item, distance: item.distance, seq: item.seq }))
  for (const view of models) {
    if (!view.mesh.visible) continue
    const at = modelCenter(view, camera)
    items.push({ model: view, center: at.center, distance: at.distance, seq: view.seq })
  }
  const rankOf = (item: Item): number => (item.drawn ? followRank(item.drawn.follow) : 1)
  items.sort((a, b) => {
    const rank = rankOf(a) - rankOf(b)
    if (rank) return rank
    if (a.drawn?.follow) return a.seq - b.seq
    return Math.abs(a.distance - b.distance) > 0.01 ? b.distance - a.distance : a.seq - b.seq
  })
  const plates: THREE.Mesh[] = []
  const layers: DofLayer[] = []
  const overlays: THREE.Mesh[] = []
  let order = 0
  for (const item of items) {
    if (item.model) {
      // 不透明的模型先画（three 的不透明队列），半透明的和卡片一起按远近排
      item.model.mesh.renderOrder = order++
      // 描边壳、骨骼角色的各块跟着这个模型排（同一个先后、同一层景深）
      for (const extra of item.model.extra) extra.renderOrder = item.model.mesh.renderOrder
      layers.push({ objects: [item.model.mesh, ...item.model.extra], center: item.center })
      continue
    }
    const card = item.drawn
    if (card.follow) {
      card.card.mesh.renderOrder = order++
        ; (card.follow === 'front' ? overlays : plates).push(card.card.mesh)
      continue
    }
    if (card.shadowed && card.card.shadow) {
      card.card.shadow.mesh.renderOrder = order++
      layers.push(card.card.shadow.mesh)
    }
    card.card.mesh.renderOrder = order++
    layers.push(card.card.mesh)
  }
  return { plates, layers, overlays }
}

const COPY_FRAG = /* glsl */ `uniform sampler2D tSrc; varying vec2 vUv; void main() { gl_FragColor = texture2D(tSrc, vUv); }`

/** 多重采样的画布（有模型时用）和拷回渲染器画布的那一遍 */
function msaaOf(h: Host, width: number, height: number): THREE.WebGLRenderTarget {
  if (!h.msaa || h.msaa.width !== width || h.msaa.height !== height) {
    h.msaa?.dispose()
    h.msaa = new THREE.WebGLRenderTarget(width, height, { samples: 4, type: THREE.UnsignedByteType, depthBuffer: true })
    h.msaa.texture.colorSpace = THREE.NoColorSpace
    h.msaa.texture.generateMipmaps = false
  }
  return h.msaa
}

function copyToCanvas(h: Host, source: THREE.Texture): void {
  if (!h.copy) {
    const material = new THREE.ShaderMaterial({
      vertexShader: PASS_VERT,
      fragmentShader: COPY_FRAG,
      uniforms: { tSrc: { value: null } },
      depthTest: false,
      depthWrite: false,
      blending: THREE.NoBlending
    })
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material)
    mesh.frustumCulled = false
    const scene = new THREE.Scene()
    scene.add(mesh)
    h.copy = { scene, material }
  }
  h.copy.material.uniforms.tSrc.value = source
  h.renderer.setRenderTarget(null)
  h.renderer.setClearColor(0x000000, 0)
  h.renderer.clear(true, true, true)
  h.renderer.render(h.copy.scene, h.camera)
}

/**
 * 场景主体那一遍。不透明的模型在 three 的不透明队列里，永远比半透明的卡片先画 ——
 * 跟随摄像机的背景（拍的素材）就会盖在模型上面。所以有模型又有背景时分三次画：背景 → 场景 → 前景
 */
function drawMain(h: Host, cache: SceneCache, plates: THREE.Mesh[], overlays: THREE.Mesh[], models: number): void {
  const r = h.renderer
  if (!models || (!plates.length && !overlays.length)) {
    r.render(cache.scene, h.camera)
    return
  }
  const show = (meshes: THREE.Mesh[], on: boolean): boolean[] => meshes.map((mesh) => {
    const was = mesh.visible
    mesh.visible = on && was
    return was
  })
  const restore = (meshes: THREE.Mesh[], was: boolean[]): void => meshes.forEach((mesh, i) => { mesh.visible = was[i] ?? true })
  if (plates.length) {
    const front = show(overlays, false)
    r.render(cache.anchor, h.camera)
    restore(overlays, front)
  }
  cache.anchor.visible = false
  r.render(cache.scene, h.camera)
  cache.anchor.visible = true
  if (overlays.length) {
    const back = show(plates, false)
    r.render(cache.anchor, h.camera)
    restore(plates, back)
  }
}

/**
 * 渲染一个渲染3D 节点的场景，画进 out（调用方自己的画布，尺寸 = width × height）。
 * key = 这个场景的缓存键（见 scene3dRenderKey）；images = 平面用的图（图像节点 id → 画布）；
 * shadows = 投影剪影（shadowKeyOf → 画布）。返回 false = 3D 渲染不可用，调用方自己兜底。
 */
export function renderScene3d(
  key: string,
  desc: SceneDesc,
  images: Map<string, HTMLCanvasElement>,
  shadows: Map<string, HTMLCanvasElement>,
  width: number,
  height: number,
  out: CanvasRenderingContext2D
): boolean {
  const h = activeHost()
  if (!h) return false
  try {
    if (h.canvas.width !== width || h.canvas.height !== height) h.renderer.setSize(width, height, false)
    poseCamera(h.camera, desc.camera, width, height)
    // 卡通渲染（三渲二）：这个场景的设置、描边按画面像素算、主光方向（见 toon.ts）
    setActiveToon(desc.render?.toon)
    setToonFrame(width, height, desc.render?.toon?.light)
    const { cache, drawn, models, lights } = syncScene(h, key, desc, images, shadows, h.camera)
    for (const item of drawn) sortBentCard(item.card.mesh, h.camera)
    const lit = cache.lit
    lit?.update(desc, h.camera, width, height, models, lights)
    const { plates, layers, overlays } = sortForDraw(drawn, models, h.camera)
    const lens = desc.camera.dof
    const visibleModels = models.filter((view) => view.mesh.visible).length
    const r = h.renderer
    if (lens && layers.length) {
      if (!h.dof || h.dof.width !== width || h.dof.height !== height) {
        h.dof?.dispose()
        h.dof = new LayerDof(width, height)
      }
      // 跟随摄像机的平面是拍好的画面（焦点已经在素材里了）：背景当底垫着、前景最后盖上，都不再模糊
      h.dof.render(
        r,
        cache.scene,
        h.camera,
        layers,
        { focalMm: desc.camera.focalMm, focus: lens.focus, fStop: lens.fStop },
        width / SENSOR_WIDTH_MM,
        plates,
        overlays,
        lit?.hasBackdrop ? (target) => lit.renderBackdrop(target, h.camera) : undefined
      )
      lit?.sky.renderOverlay(null)
    } else {
      // 有模型时画进多重采样的画布（模型的边不锯齿）；只有卡片时照旧直接画（和以前逐像素一样）
      const target = visibleModels ? msaaOf(h, width, height) : null
      r.setRenderTarget(target)
      r.setClearColor(0x000000, 0)
      r.clear(true, true, true)
      const autoClear = r.autoClear
      r.autoClear = false
      try {
        lit?.renderBackdrop(target, h.camera)
        r.setRenderTarget(target)
        drawMain(h, cache, plates, overlays, visibleModels)
        lit?.sky.renderOverlay(target)
      } finally {
        r.autoClear = autoClear
      }
      if (target) copyToCanvas(h, target.texture)
    }
    // 必须在同一个同步段里拷走（见文件头）
    out.clearRect(0, 0, out.canvas.width, out.canvas.height)
    out.drawImage(h.canvas, 0, 0, out.canvas.width, out.canvas.height)
    return !h.lost
  } catch (error) {
    previewLog.error('scene3d', '3D合成这一帧没渲染出来', error, { key, 平面数: planeCount(desc) })
    return false
  }
}

function planeCount(desc: SceneDesc): number {
  let n = 0
  const walk = (objects: readonly SceneObject[]): void => {
    for (const object of objects) {
      if (object.kind === 'plane') n += 1
      else if (object.kind === 'group') walk(object.children)
    }
  }
  walk(desc.objects)
  return n
}

// ── 2D 图像处理（抠像）：一遍全屏着色 ──

const PASS_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`

/**
 * 色度抠像：和剪辑页效果「色度抠像」（effects.ts 的 applyChromaBox）同一个算法、同一套参数 ——
 * Rec.601 色度平面上到抠像色的距离（可选 3×3 平均）→ 相似度 / 边缘融合 → 伽马 → 反转 → 黑白场裁切，
 * 再按主色通道压溢色、按透明程度去一点饱和。贴图是预乘的，先还原成直通色再算，输出再预乘回去。
 */
const KEY_FRAG = /* glsl */ `
uniform sampler2D map;
uniform vec2 texel;
uniform vec2 keyUv;
uniform int keyChan;
uniform float similarity;
uniform float blendWidth;
uniform float spill;
uniform float clipBlack;
uniform float clipWhite;
uniform float gamma;
uniform float invert;
uniform float smoothing;
uniform float matte;
varying vec2 vUv;
vec2 uvOf(vec3 c) {
  return vec2(-0.168736 * c.r - 0.331264 * c.g + 0.5 * c.b, 0.5 * c.r - 0.418688 * c.g - 0.081312 * c.b);
}
vec3 straight(vec4 p) { return p.a > 0.0 ? p.rgb / p.a : vec3(0.0); }
float distAt(vec2 uv) {
  vec2 at = clamp(uv, texel * 0.5, vec2(1.0) - texel * 0.5);
  return distance(uvOf(straight(texture2D(map, at))), keyUv);
}
void main() {
  vec4 src = texture2D(map, vUv);
  vec3 c = straight(src);
  float d = 0.0;
  if (smoothing > 0.5) {
    for (int oy = -1; oy <= 1; oy++) {
      for (int ox = -1; ox <= 1; ox++) d += distAt(vUv + vec2(float(ox), float(oy)) * texel);
    }
    d /= 9.0;
  } else {
    d = distance(uvOf(c), keyUv);
  }
  float a = blendWidth > 1e-4 ? clamp((d - similarity) / blendWidth, 0.0, 1.0) : (d > similarity ? 1.0 : 0.0);
  if (gamma != 1.0) a = pow(a, gamma);
  if (invert > 0.5) a = 1.0 - a;
  if (clipWhite > clipBlack) a = clamp((a - clipBlack) / max(1e-4, clipWhite - clipBlack), 0.0, 1.0);
  if (spill > 0.0) {
    float others = keyChan == 0 ? (c.g + c.b) * 0.5 : keyChan == 1 ? (c.r + c.b) * 0.5 : (c.r + c.g) * 0.5;
    float chan = keyChan == 0 ? c.r : keyChan == 1 ? c.g : c.b;
    if (chan > others) {
      float next = chan + (others - chan) * spill * (1.0 - a * 0.35);
      if (keyChan == 0) c.r = next;
      else if (keyChan == 1) c.g = next;
      else c.b = next;
    }
    float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c += (vec3(luma) - c) * clamp(spill * (1.0 - a), 0.0, 1.0) * 0.55;
  }
  c = clamp(c, 0.0, 1.0);
  float outA = src.a * a;
  gl_FragColor = matte > 0.5 ? vec4(vec3(outA), 1.0) : vec4(c * outA, outA);
}`

export type KeyParams = {
  color: [number, number, number]
  similarity: number
  blend: number
  spill: number
  clipBlack: number
  clipWhite: number
  gamma: number
  invert: boolean
  smooth: boolean
  matte: boolean
}

/** 一遍全屏着色：source 进、out 出（out 的画布要和 source 一样大）。返回 false = WebGL 不可用 */
function runImagePass(
  kind: string,
  fragment: string,
  uniforms: Record<string, THREE.IUniform>,
  source: HTMLCanvasElement,
  out: CanvasRenderingContext2D
): boolean {
  const h = activeHost()
  if (!h) return false
  try {
    const w = Math.max(1, source.width)
    const hh = Math.max(1, source.height)
    if (h.canvas.width !== w || h.canvas.height !== hh) h.renderer.setSize(w, hh, false)
    let pass = h.passes.get(kind)
    if (!pass) {
      const texture = new THREE.Texture()
      texture.colorSpace = THREE.NoColorSpace
      texture.premultiplyAlpha = true
      texture.generateMipmaps = false
      // 逐像素取（3×3 平均要取到正好的邻居，不要插值）
      texture.minFilter = THREE.NearestFilter
      texture.magFilter = THREE.NearestFilter
      const material = new THREE.ShaderMaterial({
        vertexShader: PASS_VERT,
        fragmentShader: fragment,
        uniforms: { ...uniforms, map: { value: texture } },
        depthTest: false,
        depthWrite: false,
        blending: THREE.NoBlending
      })
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material)
      mesh.frustumCulled = false
      const scene = new THREE.Scene()
      scene.add(mesh)
      pass = { scene, material, texture }
      h.passes.set(kind, pass)
    }
    for (const [key, slot] of Object.entries(uniforms)) {
      const target = pass.material.uniforms[key]
      if (target) target.value = slot.value
    }
    setTextureImage(pass.texture, source)
    h.renderer.setRenderTarget(null)
    h.renderer.setClearColor(0x000000, 0)
    h.renderer.clear(true, true, true)
    h.renderer.render(pass.scene, h.camera)
    // 和渲染3D 一样：同一个同步段里拷走
    out.clearRect(0, 0, out.canvas.width, out.canvas.height)
    out.drawImage(h.canvas, 0, 0, out.canvas.width, out.canvas.height)
    return !h.lost
  } catch (error) {
    previewLog.error('scene3d', '3D合成的图像处理（抠像）这一帧没算出来', error, { kind })
    return false
  }
}

/** 抠像节点：source 抠好画进 out（同样大）。返回 false = WebGL 不可用 */
export function keyImage(params: KeyParams, source: HTMLCanvasElement, out: CanvasRenderingContext2D): boolean {
  const [kr, kg, kb] = params.color
  const keyChan = kg >= kr && kg >= kb ? 1 : kb >= kr ? 2 : 0
  const keyUv = new THREE.Vector2(-0.168736 * kr - 0.331264 * kg + 0.5 * kb, 0.5 * kr - 0.418688 * kg - 0.081312 * kb)
  return runImagePass(
    'key',
    KEY_FRAG,
    {
      texel: { value: new THREE.Vector2(1 / Math.max(1, source.width), 1 / Math.max(1, source.height)) },
      keyUv: { value: keyUv },
      keyChan: { value: keyChan },
      similarity: { value: params.similarity },
      blendWidth: { value: params.blend },
      spill: { value: params.spill },
      clipBlack: { value: params.clipBlack },
      clipWhite: { value: params.clipWhite },
      gamma: { value: params.gamma },
      invert: { value: params.invert ? 1 : 0 },
      smoothing: { value: params.smooth ? 1 : 0 },
      matte: { value: params.matte ? 1 : 0 }
    },
    source,
    out
  )
}

/** 一个 3D合成片段（宿主片段@子时间线）里某个渲染3D 节点的场景缓存键 */
export function scene3dRenderKey(clipKey: string, renderNodeId: string): string {
  return `${clipKey}/${renderNodeId}`
}

/** 片段被删 / 子引擎被清时调：放掉这个片段所有渲染3D 的 three 场景和贴图 */
export function disposeScene3dKey(clipKey: string): void {
  if (!host) return
  for (const [key, cache] of [...host.scenes]) {
    if (key !== clipKey && !key.startsWith(`${clipKey}/`)) continue
    disposeCache(cache)
    host.scenes.delete(key)
  }
}

/** 这一帧没再用到的渲染3D 场景（节点删了、断开了）放掉 */
export function pruneScene3dScenes(clipKey: string, live: ReadonlySet<string>): void {
  if (!host) return
  for (const [key, cache] of [...host.scenes]) {
    if (!key.startsWith(`${clipKey}/`) || live.has(key)) continue
    disposeCache(cache)
    host.scenes.delete(key)
  }
}

/** 3D 渲染器现在能不能用（给诊断和界面提示用） */
export function scene3dAvailable(): boolean {
  return Boolean(activeHost())
}
