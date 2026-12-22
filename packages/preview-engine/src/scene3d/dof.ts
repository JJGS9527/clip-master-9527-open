/**
 * 逐层景深（第 0 阶段验证过的做法）：每张平面单独渲染，按「这个像素在平面上离摄像机多远」解析地算弥散圆半径，
 * 在半径内均匀取样求平均（透明处按 0 算：边缘自然羽化、前景的虚边能盖到后面），再由远到近叠。
 *
 * 和验证版的区别：输入是预乘 alpha；底是透明的（3D合成片段没画到的地方要透出时间线上下面的轨道）。
 */
import * as THREE from 'three'

const SAMPLES = 48

const gatherFrag = /* glsl */ `
uniform sampler2D tLayer;
uniform sampler2D tAcc;
uniform vec2 uSize;
uniform vec3 uPlaneN;
uniform vec3 uPlaneP;
uniform vec2 uTan;
uniform float uCocK;
uniform float uFocus;
uniform float uF;
uniform float uMaxR;
varying vec2 vUv;
float cocAt(vec2 uv) {
  vec2 ndc = uv * 2.0 - 1.0;
  vec3 dir = vec3(ndc.x * uTan.x, ndc.y * uTan.y, -1.0);
  float denom = dot(uPlaneN, dir);
  float t = abs(denom) < 1e-6 ? 1e9 : dot(uPlaneN, uPlaneP) / denom;
  float z = t > 0.0 ? t : 1e9;
  return min(uMaxR, uCocK * abs(z - uFocus) / (z * max(1.0, uFocus - uF)));
}
void main() {
  float r = cocAt(vUv);
  vec4 sum = vec4(0.0);
  if (r < 0.5) {
    sum = texture2D(tLayer, vUv);
  } else {
    for (int i = 0; i < ${SAMPLES}; i++) {
      float fi = float(i);
      float rad = r * sqrt((fi + 0.5) / ${SAMPLES}.0);
      float th = fi * 2.39996323;
      sum += texture2D(tLayer, vUv + vec2(cos(th), sin(th)) * rad / uSize);
    }
    sum /= ${SAMPLES}.0;
  }
  vec4 acc = texture2D(tAcc, vUv);
  gl_FragColor = sum + acc * (1.0 - sum.a);
}`

const vert = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`
const copyFrag = /* glsl */ `uniform sampler2D tSrc; varying vec2 vUv; void main() { gl_FragColor = texture2D(tSrc, vUv); }`

function target(width: number, height: number, depthBuffer = false): THREE.WebGLRenderTarget {
  const rt = new THREE.WebGLRenderTarget(width, height, { type: THREE.UnsignedByteType, depthBuffer })
  rt.texture.colorSpace = THREE.NoColorSpace
  rt.texture.generateMipmaps = false
  rt.texture.minFilter = THREE.LinearFilter
  rt.texture.magFilter = THREE.LinearFilter
  return rt
}

/**
 * 景深的一层：一张卡片（网格，平面法线 = 它自己的 +Z），或者一块模型（几个物体，按它中心的远近当一张正对摄像机的平面算弥散圆）
 */
export type DofLayer = THREE.Mesh | { objects: THREE.Object3D[]; center: THREE.Vector3 }

function layerObjects(layer: DofLayer): THREE.Object3D[] {
  return 'isMesh' in layer && (layer as THREE.Mesh).isMesh ? [layer as THREE.Mesh] : (layer as { objects: THREE.Object3D[] }).objects
}

/** 相邻两块模型的弥散圆半径差不到这么多像素，就并成一层画（模糊程度一样，分开画只是白多几遍全屏取样） */
const MERGE_PX = 0.5

/**
 * 把排好序的层里**相邻的模型块**按弥散圆半径并起来。
 *
 * 每一层都要整场景画一遍（含阴影贴图）再做一遍 48 次取样的全屏模糊。模型的每个部件都是单独一层：
 * 水果角色五六十个部件、导入的模型上百块，开景深时一帧就是几十上百遍全屏取样，播放、拖参数都卡。
 * 同一个角色的部件离镜头一样远，弥散圆几乎一样大 —— 并成一层画出来和分开画差不到半个像素。
 * 卡片（平面）不并：它们按自己的平面法线逐像素算弥散圆，斜着放的卡片各处模糊不一样。
 * 只和这一串的第一块比，不会一块接一块地慢慢漂远。
 */
function mergeModelLayers(
  layers: DofLayer[],
  camera: THREE.Camera,
  coc: (z: number) => number
): DofLayer[] {
  const out: DofLayer[] = []
  let run: { objects: THREE.Object3D[]; center: THREE.Vector3; r: number } | null = null
  const view = new THREE.Vector3()
  for (const layer of layers) {
    if ('isMesh' in layer && (layer as THREE.Mesh).isMesh) {
      run = null
      out.push(layer)
      continue
    }
    const model = layer as { objects: THREE.Object3D[]; center: THREE.Vector3 }
    // 和着色器的 cocAt 一样：正对镜头、过模型中心的平面，沿视线的距离
    view.copy(model.center).applyMatrix4(camera.matrixWorldInverse)
    const z = -view.z > 0 ? -view.z : 1e9
    const r = coc(z)
    if (run && Math.abs(r - run.r) < MERGE_PX) {
      run.objects.push(...model.objects)
      continue
    }
    run = { objects: [...model.objects], center: model.center, r }
    out.push(run)
  }
  return out
}

export class LayerDof {
  private readonly layerRT: THREE.WebGLRenderTarget
  private readonly acc: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget]
  private readonly gather: THREE.ShaderMaterial
  private readonly copy: THREE.ShaderMaterial
  private readonly quad: THREE.Mesh
  private readonly quadScene = new THREE.Scene()
  private readonly quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly modelView = new THREE.Matrix4()
  private readonly normal = new THREE.Matrix3()

  constructor(readonly width: number, readonly height: number) {
    // 单层的画布带深度：一层层画下来深度一直留着（见 render），后画的平面被前面画过的不透明像素挡住的部分不画
    this.layerRT = target(width, height, true)
    this.acc = [target(width, height), target(width, height)]
    const pass = { vertexShader: vert, depthTest: false, depthWrite: false, blending: THREE.NoBlending }
    this.gather = new THREE.ShaderMaterial({
      ...pass,
      fragmentShader: gatherFrag,
      uniforms: {
        tLayer: { value: null },
        tAcc: { value: null },
        uSize: { value: new THREE.Vector2(width, height) },
        uPlaneN: { value: new THREE.Vector3() },
        uPlaneP: { value: new THREE.Vector3() },
        uTan: { value: new THREE.Vector2() },
        uCocK: { value: 0 },
        uFocus: { value: 1 },
        uF: { value: 50 },
        uMaxR: { value: 32 }
      }
    })
    this.copy = new THREE.ShaderMaterial({ ...pass, fragmentShader: copyFrag, uniforms: { tSrc: { value: null } } })
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.copy)
    this.quad.frustumCulled = false
    this.quadScene.add(this.quad)
  }

  /**
   * 画一帧到 renderer 自己的画布上。meshes 要由远到近排好；focus = 对焦距离（沿视线，毫米）。
   * sensorScale = 画面宽 / 底片宽（像素每毫米底片），弥散圆换算成像素用。
   * backdrop = 垫在最底下、不模糊的面片（跟随摄像机的素材背景），先按它们的 renderOrder 直接画进底，再一层层叠 meshes；
   * overlay = 最后盖在最上面、不模糊的面片（跟随摄像机的前景，抠好的人物）。
   * 深度：单层画布的深度这一帧只清一次，每层只清颜色 —— 和不开景深时一样，后画的层被前面的层（不透明的像素）挡住的部分不画，
   * 挡完再模糊。所以这里关掉渲染器的自动清屏，自己清。
   */
  render(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    meshes: DofLayer[],
    lens: { focalMm: number; focus: number; fStop: number },
    sensorScale: number,
    backdrop: THREE.Mesh[] = [],
    overlay: THREE.Mesh[] = [],
    /** 天空、云：清完底先画（不模糊，焦点外的远处本来就看不清细节） */
    sky?: (target: THREE.WebGLRenderTarget) => void
  ): void {
    const autoClear = renderer.autoClear
    renderer.autoClear = false
    try {
      this.draw(renderer, scene, camera, meshes, lens, sensorScale, backdrop, overlay, sky)
    } finally {
      renderer.autoClear = autoClear
    }
  }

  private draw(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    meshes: DofLayer[],
    lens: { focalMm: number; focus: number; fStop: number },
    sensorScale: number,
    backdrop: THREE.Mesh[],
    overlay: THREE.Mesh[],
    sky?: (target: THREE.WebGLRenderTarget) => void
  ): void {
    const u = this.gather.uniforms
    const tanY = Math.tan((camera.fov * Math.PI) / 360)
    u.uTan.value.set(tanY * camera.aspect, tanY)
    u.uCocK.value = ((lens.focalMm * lens.focalMm) / lens.fStop) * sensorScale
    u.uFocus.value = lens.focus
    u.uF.value = lens.focalMm
    u.uMaxR.value = 32 * (this.width / 1080)
    {
      const cocK = u.uCocK.value as number
      const maxR = u.uMaxR.value as number
      meshes = mergeModelLayers(meshes, camera, (z) => Math.min(maxR, (cocK * Math.abs(z - lens.focus)) / (z * Math.max(1, lens.focus - lens.focalMm))))
    }
    renderer.setClearColor(0x000000, 0)
    renderer.setRenderTarget(this.acc[0])
    renderer.clear(true, true, true)
    if (sky) {
      sky(this.acc[0])
      renderer.setRenderTarget(this.acc[0])
    }
    let src = 0
    const layerSets = meshes.map(layerObjects)
    const all = [...backdrop, ...layerSets.flat(), ...overlay]
    const visible = all.map((mesh) => mesh.visible)
    if (backdrop.length) {
      // 底：只画背景面片（原本就藏着的照样藏着）
      all.forEach((mesh, i) => { mesh.visible = i < backdrop.length && (visible[i] ?? true) })
      renderer.render(scene, camera)
    }
    let first = true
    meshes.forEach((layer, index) => {
      const own = new Set(layerSets[index])
      all.forEach((other, i) => { other.visible = own.has(other) && (visible[i] ?? true) })
      renderer.setRenderTarget(this.layerRT)
      // 颜色每层清；深度只在第一层前清，前面各层留下的一直挡着后面的
      renderer.clear(true, first, first)
      first = false
      renderer.render(scene, camera)
      if ('isMesh' in layer && (layer as THREE.Mesh).isMesh) {
        const mesh = layer as THREE.Mesh
        this.modelView.multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld)
        this.normal.getNormalMatrix(this.modelView)
        u.uPlaneN.value.set(0, 0, 1).applyMatrix3(this.normal).normalize()
        u.uPlaneP.value.setFromMatrixPosition(this.modelView)
      } else {
        // 模型：当成过它中心、正对摄像机的一张平面
        u.uPlaneN.value.set(0, 0, 1)
        u.uPlaneP.value.copy((layer as { center: THREE.Vector3 }).center).applyMatrix4(camera.matrixWorldInverse)
      }
      u.tLayer.value = this.layerRT.texture
      u.tAcc.value = this.acc[src].texture
      this.quad.material = this.gather
      renderer.setRenderTarget(this.acc[1 - src])
      renderer.render(this.quadScene, this.quadCam)
      src = 1 - src
    })
    if (overlay.length) {
      // 前景：一起画进一层，按半径 0 叠上去（不模糊）。平面参数随便给一个合法的，免得算弥散圆时出 NaN
      const start = all.length - overlay.length
      all.forEach((mesh, i) => { mesh.visible = i >= start && (visible[i] ?? true) })
      renderer.setRenderTarget(this.layerRT)
      renderer.clear(true, true, true)
      renderer.render(scene, camera)
      u.uPlaneN.value.set(0, 0, 1)
      u.uPlaneP.value.set(0, 0, -1)
      u.uMaxR.value = 0
      u.tLayer.value = this.layerRT.texture
      u.tAcc.value = this.acc[src].texture
      this.quad.material = this.gather
      renderer.setRenderTarget(this.acc[1 - src])
      renderer.render(this.quadScene, this.quadCam)
      src = 1 - src
    }
    all.forEach((mesh, i) => { mesh.visible = visible[i] ?? true })
    this.copy.uniforms.tSrc.value = this.acc[src].texture
    this.quad.material = this.copy
    renderer.setRenderTarget(null)
    renderer.render(this.quadScene, this.quadCam)
  }

  dispose(): void {
    this.layerRT.dispose()
    for (const rt of this.acc) rt.dispose()
    this.gather.dispose()
    this.copy.dispose()
    this.quad.geometry.dispose()
  }
}
