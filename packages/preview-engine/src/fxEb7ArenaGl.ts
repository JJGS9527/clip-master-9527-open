/**
 * 三维动效 风格21「AI 剪辑大测评」的 WebGL2 舞台渲染器（three.js，引擎里已有）。
 *
 * 画法：所有分镜摆在同一块大画布（z = 0 的平面）上，透视镜头在相邻分镜之间平移。
 * 每帧由 fxEb7Arena.ts 算出一张「绘制清单」（ArenaFrame），这里只负责按清单画：
 *
 * 1. 背景：全屏着色器，按镜头的世界坐标算图案（网格、星点这类背景随镜头有视差）；
 * 2. 面板：圆角矩形四边形（视频帧 / 图片 / 文字贴图 / 纯色），可带模糊、压暗、描边、投影，能在三维里转；
 * 3. 玻璃卡：先把前两步画进渲染目标，缩半尺寸做两遍高斯模糊，卡片按屏幕坐标取模糊后的背景再叠一层白；
 * 4. 收尾：渲染目标 → 画布，镜头在动时沿运动方向做运动模糊；最后画不随镜头动的一层（主播小窗）。
 *
 * 文字先用 Canvas2D 排成贴图（fxEb7Arena.ts 里），这里只当贴图用。
 * 视频帧不直接当贴图（离屏时 Chromium 把 <video> 传进 WebGL 是黑的），先拷进一块 2D 画布再上传；
 * 某一路这一帧没有画面（片段还没开始 / 已经结束）时沿用它上一次的画面，免得镜头经过时闪黑。
 * 拿不到 WebGL2 时返回 null，调用方画一张纯色兜底，不会黑屏。
 */
import * as THREE from 'three'
import { previewLog } from './previewLog'

export type Rgba = [number, number, number, number]

export type ArenaQuad = {
  /** 正数为撕纸纤维随机种子，局部坐标取样，随纸片一起走。 */
  paper?: number
  /** panel = 普通面板；glass = 玻璃卡（取模糊后的背景）；shadow = 柔和投影 */
  kind: 'panel' | 'glass' | 'shadow'
  /** 世界坐标（像素单位，y 向上）；hud 时是画面像素（左上角起，y 向下）的左上角 */
  x: number
  y: number
  z?: number
  w: number
  h: number
  rx?: number
  ry?: number
  rz?: number
  src?: CanvasImageSource | null
  /** 贴图缓存键：同一个键只上传一次（文字、图片）；live 的每帧重新上传 */
  key?: string
  live?: boolean
  fit?: 'cover' | 'contain' | 'stretch'
  /** cover 裁切时保留哪里（0 顶 – 1 底） */
  focusY?: number
  /** 只取贴图的这一块（左、下、宽、高，0 – 1）：擦除对比把同一路画面切成两半；给了就不按 fit 算 */
  uv?: [number, number, number, number]
  fill?: Rgba
  radius?: number
  border?: number
  borderColor?: Rgba
  opacity?: number
  /** 贴图模糊（0 – 1） */
  blur?: number
  /** 压暗（0 – 1） */
  dim?: number
  /** 投影的柔和半径（像素） */
  soft?: number
  /** 玻璃卡叠的白（rgb + 浓度） */
  tint?: Rgba
  order?: number
  hud?: boolean
}

export type ArenaBg = {
  mode: number
  color: [number, number, number]
  line: [number, number, number]
  accent: [number, number, number]
  density: number
  opacity: number
  speed: number
  parallax: number
  time: number
}

export type ArenaFrame = {
  W: number
  H: number
  /** 镜头看向的世界坐标；zoom 1 = 一个分镜正好铺满画面；tilt 俯仰（弧度） */
  cam: { x: number; y: number; zoom: number; tilt?: number }
  /** 运动模糊（画面像素，沿这个方向） */
  blurDir: [number, number]
  bg: ArenaBg
  /** 玻璃卡背景虚化半径（画面像素） */
  glassBlur: number
  quads: ArenaQuad[]
}

/** 舞台的竖直视角：小一点透视弱，镜头平移时不像鱼眼 */
export const ARENA_FOV = 28

// ── 着色器 ────────────────────────────────────────────────────────────

const QUAD_VS = /* glsl */ `
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`

const QUAD_FS = /* glsl */ `
precision highp float;
in vec2 vUv;
out highp vec4 fragColor;
uniform sampler2D map;
uniform sampler2D uBack;
uniform float uHasMap;
uniform vec4 uFill;
uniform vec2 uSize;
uniform float uRadius;
uniform float uBorder;
uniform vec4 uBorderColor;
uniform float uOpacity;
uniform float uBlur;
uniform float uDim;
uniform vec4 uUvRect;
uniform float uMode;
uniform vec2 uRes;
uniform vec4 uTint;
uniform float uSoft;
uniform float uPaper;
float pulp(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(.1031, .11369, .13787));
  q += dot(q, q.yzx + 19.19);
  return fract((q.x + q.y) * q.z);
}
float sdRound(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
vec4 tap(vec2 uv) {
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return uFill;
  return texture(map, uv);
}
void main() {
  vec2 p = (vUv - 0.5) * uSize;
  float r = min(uRadius, min(uSize.x, uSize.y) * 0.5);
  float d = sdRound(p, uSize * 0.5, r);
  if (uMode > 1.5) {
    // 投影：四边各多出 uSoft 的羽化区，形状本身是去掉这一圈后的圆角框（不然整块面片都是实心灰）
    vec2 hb = max(uSize * 0.5 - uSoft, vec2(1.0));
    float ds = sdRound(p, hb, min(uRadius, min(hb.x, hb.y)));
    float a = 1.0 - smoothstep(-uSoft * 0.6, uSoft, ds);
    fragColor = vec4(uFill.rgb, a * a * uOpacity);
    return;
  }
  float fleck = 0.;
  if (uPaper > .5) {
    vec2 uv = p + uPaper * 31.;
    fleck = pulp(floor(uv)) - .5;
    float tear = pulp(floor(uv / 3.)) + pulp(floor(uv / 9.)) * .7;
    d += (.65 + tear + fleck) * clamp(min(uSize.x,uSize.y) * .023, .55, 2.3);
  }
  float aa = max(fwidth(d), 0.6);
  float inside = 1.0 - smoothstep(-aa, aa, d);
  vec4 c;
  if (uMode > 0.5) {
    vec3 back = texture(uBack, gl_FragCoord.xy / uRes).rgb;
    float sheen = 0.05 * (1.0 - vUv.y) * (1.0 - vUv.y);
    c = vec4(mix(back, uTint.rgb, uTint.a) + sheen, 1.0);
  } else if (uHasMap > 0.5) {
    vec2 uv = uUvRect.xy + vUv * uUvRect.zw;
    if (uBlur > 0.001) {
      vec2 s = vec2(uBlur * 0.018) * vec2(1.0, uSize.x / max(1.0, uSize.y)) * uUvRect.zw;
      vec4 acc = vec4(0.0);
      float wsum = 0.0;
      for (int i = -3; i <= 3; i++) {
        for (int j = -3; j <= 3; j++) {
          float w = exp(-float(i * i + j * j) / 8.0);
          acc += tap(uv + vec2(float(i), float(j)) * s) * w;
          wsum += w;
        }
      }
      c = acc / wsum;
    } else {
      c = tap(uv);
    }
    c.rgb *= 1.0 - uDim;
  } else {
    c = uFill;
    c.rgb += vec3(fleck * .065);
  }
  if (uBorder > 0.0) {
    float edge = smoothstep(-aa, aa, d + uBorder);
    c = mix(c, vec4(uBorderColor.rgb, 1.0), edge * uBorderColor.a);
  }
  fragColor = vec4(c.rgb, c.a * inside * uOpacity);
}`

const FULL_VS = /* glsl */ `
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy * 2.0, 0.0, 1.0);
}`

/**
 * 背景：12 种，按镜头的世界坐标算（world = 镜头中心 + 像素偏移 / 缩放），所以镜头平移时背景跟着走、有视差。
 * 0 纯黑 1 点阵 2 细线网格 3 透视地面网格 4 暗色柔和渐变 5 三层星点 6 景深光斑 7 顶部体积光 + 薄雾
 * 8 噪声流线 9 六边形网格 10 胶片颗粒 11 坐标画布（点格 + 坐标尺）
 */
const BG_FS = /* glsl */ `
precision highp float;
in vec2 vUv;
out highp vec4 fragColor;
uniform vec2 uRes;
uniform vec2 uCam;
uniform float uZoom;
uniform float uMode;
uniform vec3 uColor;
uniform vec3 uLine;
uniform vec3 uAccent;
uniform float uDensity;
uniform float uOpacity;
uniform float uSpeed;
uniform float uParallax;
uniform float uTime;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), u.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * noise(p); p *= 2.02; a *= 0.5; } return s; }
float gridLine(vec2 w, float cell, float width) {
  vec2 g = abs(fract(w / cell - 0.5) - 0.5) * cell;
  float d = min(g.x, g.y);
  return 1.0 - smoothstep(width * 0.5, width * 0.5 + 1.2, d);
}
void main() {
  vec2 px = gl_FragCoord.xy - uRes * 0.5;
  float S = min(uRes.x, uRes.y);
  vec2 world = uCam * uParallax + px / max(0.05, uZoom);
  float t = uTime * uSpeed;
  float cell = S * 0.06 / max(0.2, uDensity);
  vec3 col = uColor;
  float k = 0.0;
  vec3 ink = uLine;
  if (uMode > 11.5) {
    // 同一张旧纸。格线、浆痕、折痕与纸纤维全部在世界空间采样，静帧不闪烁。
    vec2 uv = world * (1080. / S);
    float scale = max(.8, 1080. / S);
    float grain = noise(uv * .84) - .5;
    float fiber = noise(uv * vec2(.15, .85)) - .5;
    float wash = fbm(uv * .006) - .48;
    float foxing = smoothstep(.72, .9, noise(uv * .019)) * smoothstep(.68, .9, noise(uv * .28));
    vec2 q = uv + vec2(grain * .45, noise(uv * .007) * .88);
    float pitch = 52. / uDensity;
    vec2 dist = abs(fract(q / pitch + .5) - .5) * pitch;
    float line = 1. - smoothstep(.6, .65 + scale, dist.y);
    float vertical = 1. - smoothstep(.3, .4 + scale, dist.x);
    float margin = abs(fract((q.x + 455.) / (pitch * 21.) + .5) - .5) * pitch * 21.;
    float fold = abs(fract((q.y + q.x * .018 + 354.) / 830. + .5) - .5) * 830.;
    col += vec3(.67,.82,1.) * (wash * .14 + grain * .083 + fiber * .057 - foxing * .18) * uSpeed;
    col -= .029 * exp(-fold * .08) * uSpeed;
    col += .035 * exp(-abs(fold - 2.) * .85) * uSpeed;
    col = mix(col, uLine, clamp((line + .24 * vertical) * uOpacity, 0., 1.));
    col = mix(col, uAccent, (1. - smoothstep(.7, .8 + scale, margin)) * uOpacity);
    fragColor = vec4(col, 1.);
    return;
  }
  if (uMode < 0.5) {
    k = 0.0;
  } else if (uMode < 1.5) {
    vec2 g = fract(world / cell) - 0.5;
    k = 1.0 - smoothstep(0.06, 0.1, length(g));
  } else if (uMode < 2.5) {
    k = gridLine(world, cell, 1.0) * 0.7 + gridLine(world, cell * 5.0, 1.6) * 0.3;
  } else if (uMode < 3.5) {
    float horizon = uRes.y * 0.52;
    float y = gl_FragCoord.y;
    if (y < horizon) {
      float depth = (horizon - y) / uRes.y;
      float z = 0.35 / max(0.004, depth);
      vec2 fw = vec2(px.x * z / S, z) * 3.0 * uDensity + vec2(uCam.x * uParallax / S, -uCam.y * uParallax / S + t * 0.2);
      vec2 g = abs(fract(fw) - 0.5);
      float lw = 0.02 * z;
      float l = 1.0 - smoothstep(lw, lw + 0.02 * z + 0.01, min(g.x, g.y));
      k = l * smoothstep(0.0, 0.25, depth) * (1.0 - smoothstep(0.6, 1.0, depth * 0.9));
    }
    k += 0.25 * (1.0 - smoothstep(0.0, uRes.y * 0.08, abs(y - horizon)));
    ink = mix(uLine, uAccent, 0.15);
  } else if (uMode < 4.5) {
    vec2 q = world / (S * 1.6 / max(0.2, uDensity));
    float n = fbm(q + vec2(t * 0.05, -t * 0.03));
    float m = fbm(q * 1.7 - vec2(t * 0.04, t * 0.02) + 3.1);
    col = mix(uColor, uLine * 0.35, smoothstep(0.35, 0.85, n));
    col = mix(col, uAccent * 0.28, smoothstep(0.55, 0.95, m) * 0.6);
    k = 0.0;
  } else if (uMode < 5.5) {
    for (int l = 0; l < 3; l++) {
      float fl = float(l);
      float par = 0.25 + fl * 0.3;
      vec2 w = (uCam * uParallax * par + px / max(0.05, uZoom)) / (cell * (2.2 - fl * 0.5));
      vec2 id = floor(w);
      vec2 f = fract(w) - 0.5;
      float rnd = h21(id + fl * 17.0);
      vec2 off = vec2(h21(id + 3.1), h21(id + 7.7)) - 0.5;
      float star = 1.0 - smoothstep(0.0, 0.04 + 0.03 * fl, length(f - off * 0.7));
      float tw = 0.6 + 0.4 * sin(t * (1.0 + rnd * 3.0) + rnd * 40.0);
      k += star * step(0.72, rnd) * tw * (0.5 + 0.25 * fl);
    }
  } else if (uMode < 6.5) {
    for (int l = 0; l < 3; l++) {
      float fl = float(l);
      vec2 w = (uCam * uParallax * (0.2 + fl * 0.25) + px / max(0.05, uZoom)) / (S * (0.32 - fl * 0.06) / max(0.3, uDensity));
      w.y += t * 0.03 * (1.0 + fl);
      vec2 id = floor(w);
      vec2 f = fract(w) - 0.5;
      float rnd = h21(id + fl * 31.0);
      vec2 off = (vec2(h21(id + 1.3), h21(id + 9.1)) - 0.5) * 0.6;
      float r = 0.12 + rnd * 0.22;
      float disc = 1.0 - smoothstep(r * 0.7, r, length(f - off));
      vec3 tint = mix(uLine, uAccent, step(0.8, rnd));
      col += tint * disc * step(0.55, rnd) * 0.16 * uOpacity;
    }
    k = 0.0;
  } else if (uMode < 7.5) {
    vec2 uv = gl_FragCoord.xy / uRes;
    float beam = exp(-pow((uv.x - 0.5 - 0.05 * sin(t * 0.3)) / 0.22, 2.0)) * smoothstep(0.0, 1.0, uv.y);
    float fog = fbm(world / (S * 0.5) + vec2(t * 0.06, 0.0));
    col = uColor + uLine * (beam * 0.22 + fog * 0.07) * uOpacity * 2.0;
    k = 0.0;
  } else if (uMode < 8.5) {
    vec2 q = world / (S * 0.9 / max(0.2, uDensity));
    float n = fbm(q * 0.8 + vec2(0.0, t * 0.05));
    float lines = abs(fract(n * 9.0 + q.y * 0.6 - t * 0.04) - 0.5);
    k = (1.0 - smoothstep(0.0, 0.05, lines)) * 0.8;
  } else if (uMode < 9.5) {
    vec2 r = vec2(1.0, 1.7320508);
    vec2 h = r * 0.5;
    vec2 w = world / cell * 0.6;
    vec2 a = mod(w, r) - h;
    vec2 b = mod(w - h, r) - h;
    vec2 gv = dot(a, a) < dot(b, b) ? a : b;
    vec2 ap = abs(gv);
    float edge = 0.5 - max(dot(ap, normalize(vec2(1.0, 1.7320508))), ap.x);
    k = 1.0 - smoothstep(0.0, 0.035, edge);
  } else if (uMode < 10.5) {
    float g = h21(gl_FragCoord.xy + floor(t * 24.0) * 13.1) - 0.5;
    col = uColor + vec3(g) * 0.08 * uOpacity * 2.0 + uLine * 0.04 * (1.0 - length(vUv - 0.5) * 1.3);
    k = 0.0;
  } else {
    vec2 g = fract(world / cell) - 0.5;
    k = (1.0 - smoothstep(0.05, 0.09, length(g))) * 0.8;
    float edgeX = gl_FragCoord.x;
    float edgeY = uRes.y - gl_FragCoord.y;
    float band = S * 0.035;
    float tick = 1.0 - smoothstep(0.6, 1.6, abs(fract(world.x / (cell * 2.0)) - 0.5) * cell * 2.0);
    float tickY = 1.0 - smoothstep(0.6, 1.6, abs(fract(world.y / (cell * 2.0)) - 0.5) * cell * 2.0);
    if (edgeY < band) { col = mix(col, uLine * 0.12, 0.8); k = max(k, tick * step(band * 0.45, edgeY)); }
    if (edgeX < band) { col = mix(col, uLine * 0.12, 0.8); k = max(k, tickY * step(band * 0.45, edgeX)); }
  }
  fragColor = vec4(mix(col, ink, clamp(k * uOpacity, 0.0, 1.0)), 1.0);
}`

/** 收尾：渲染目标 → 画布，沿 uDir 做 9 次取样的运动模糊（uDir = 0 时就是原样拷贝） */
const POST_FS = /* glsl */ `
precision highp float;
in vec2 vUv;
out highp vec4 fragColor;
uniform sampler2D tSrc;
uniform vec2 uDir;
uniform vec2 uRes;
void main() {
  vec2 step = uDir / uRes / 8.0;
  if (dot(uDir, uDir) < 0.25) { fragColor = texture(tSrc, vUv); return; }
  vec4 acc = vec4(0.0);
  for (int i = -4; i <= 4; i++) acc += texture(tSrc, vUv + step * float(i));
  fragColor = acc / 9.0;
}`

/** 玻璃卡的背景虚化：可分离高斯，一遍横一遍竖 */
const BLUR_FS = /* glsl */ `
precision highp float;
in vec2 vUv;
out highp vec4 fragColor;
uniform sampler2D tSrc;
uniform vec2 uStep;
void main() {
  vec4 acc = texture(tSrc, vUv) * 0.1964;
  acc += (texture(tSrc, vUv + uStep * 1.4118) + texture(tSrc, vUv - uStep * 1.4118)) * 0.2969;
  acc += (texture(tSrc, vUv + uStep * 3.2941) + texture(tSrc, vUv - uStep * 3.2941)) * 0.0945;
  acc += (texture(tSrc, vUv + uStep * 5.1765) + texture(tSrc, vUv - uStep * 5.1765)) * 0.0104;
  fragColor = acc;
}`

// ── 宿主 ──────────────────────────────────────────────────────────────

type TexEntry = { tex: THREE.Texture; canvas: HTMLCanvasElement | null; w: number; h: number; used: number; has: boolean }

type Host = {
  renderer: THREE.WebGLRenderer
  camera: THREE.PerspectiveCamera
  hudCamera: THREE.OrthographicCamera
  fullCamera: THREE.OrthographicCamera
  main: THREE.Scene
  glass: THREE.Scene
  hud: THREE.Scene
  full: THREE.Scene
  fullQuad: THREE.Mesh
  bgMat: THREE.ShaderMaterial
  postMat: THREE.ShaderMaterial
  blurMat: THREE.ShaderMaterial
  pool: THREE.Mesh[]
  geom: THREE.PlaneGeometry
  rtA: THREE.WebGLRenderTarget | null
  rtB: THREE.WebGLRenderTarget | null
  rtC: THREE.WebGLRenderTarget | null
  tex: Map<string, TexEntry>
  white: THREE.DataTexture
  frame: number
  lost: boolean
}

let host: Host | null = null
let failedAt = 0

function fullMaterial(fs: string, uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ vertexShader: FULL_VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, glslVersion: THREE.GLSL3 })
}

function createHost(): Host | null {
  if (failedAt && performance.now() - failedAt < 5000) return null
  try {
    const canvas = document.createElement('canvas')
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: false, antialias: true, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' })
    renderer.setPixelRatio(1)
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace
    renderer.toneMapping = THREE.NoToneMapping
    renderer.autoClear = false
    const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
    white.needsUpdate = true
    const bgMat = fullMaterial(BG_FS, {
      uRes: { value: new THREE.Vector2(1, 1) },
      uCam: { value: new THREE.Vector2() },
      uZoom: { value: 1 },
      uMode: { value: 0 },
      uColor: { value: new THREE.Vector3() },
      uLine: { value: new THREE.Vector3(1, 1, 1) },
      uAccent: { value: new THREE.Vector3(1, 0.4, 0.2) },
      uDensity: { value: 1 },
      uOpacity: { value: 0.2 },
      uSpeed: { value: 1 },
      uParallax: { value: 1 },
      uTime: { value: 0 }
    })
    const postMat = fullMaterial(POST_FS, { tSrc: { value: null }, uDir: { value: new THREE.Vector2() }, uRes: { value: new THREE.Vector2(1, 1) } })
    const blurMat = fullMaterial(BLUR_FS, { tSrc: { value: null }, uStep: { value: new THREE.Vector2() } })
    const full = new THREE.Scene()
    const fullQuad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), bgMat)
    fullQuad.frustumCulled = false
    full.add(fullQuad)
    const created: Host = {
      renderer,
      camera: new THREE.PerspectiveCamera(ARENA_FOV, 1, 1, 100000),
      hudCamera: new THREE.OrthographicCamera(0, 1, 0, -1, -10, 10),
      fullCamera: new THREE.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, -1, 1),
      main: new THREE.Scene(),
      glass: new THREE.Scene(),
      hud: new THREE.Scene(),
      full,
      fullQuad,
      bgMat,
      postMat,
      blurMat,
      pool: [],
      geom: new THREE.PlaneGeometry(1, 1),
      rtA: null,
      rtB: null,
      rtC: null,
      tex: new Map(),
      white,
      frame: 0,
      lost: false
    }
    canvas.addEventListener('webglcontextlost', (event) => {
      // Intentional teardown also dispatches a loss event, often after the next host was created.
      if (host !== created) return
      event.preventDefault()
      created.lost = true
      previewLog.error('effects', '「AI 剪辑大测评」舞台的 WebGL 上下文丢了，下一帧重建', undefined, {})
    })
    previewLog.info('effects', '「AI 剪辑大测评」舞台渲染器已建', { 最大贴图: renderer.capabilities.maxTextureSize })
    return created
  } catch (error) {
    failedAt = performance.now()
    previewLog.error('effects', '「AI 剪辑大测评」舞台拿不到 WebGL2，画面改用纯色兜底', error)
    return null
  }
}

function disposeHost(h: Host): void {
  for (const e of h.tex.values()) e.tex.dispose()
  h.rtA?.dispose()
  h.rtB?.dispose()
  h.rtC?.dispose()
  h.tex.clear()
  for (const mesh of h.pool) {
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) material.dispose()
  }
  h.geom.dispose()
  h.fullQuad.geometry.dispose()
  h.bgMat.dispose()
  h.blurMat.dispose()
  h.postMat.dispose()
  h.white.dispose()
  const canvas = h.renderer.domElement
  const lost = h.renderer.getContext().isContextLost()
  h.renderer.dispose()
  if (!lost) h.renderer.forceContextLoss()
  canvas.width = canvas.height = 0
}

export function disposeArenaGl(): void {
  const old = host
  host = null
  if (old) disposeHost(old)
}

function getHost(): Host | null {
  if (host?.lost) {
    disposeHost(host)
    host = null
  }
  if (!host) host = createHost()
  return host
}

function ensureTargets(h: Host, W: number, H: number): void {
  const make = (w: number, ht: number): THREE.WebGLRenderTarget => new THREE.WebGLRenderTarget(w, ht, { depthBuffer: true, samples: 0, type: THREE.UnsignedByteType })
  if (!h.rtA || h.rtA.width !== W || h.rtA.height !== H) {
    h.rtA?.dispose()
    h.rtA = make(W, H)
  }
  const hw = Math.max(1, Math.round(W / 2))
  const hh = Math.max(1, Math.round(H / 2))
  if (!h.rtB || h.rtB.width !== hw || h.rtB.height !== hh) {
    h.rtB?.dispose()
    h.rtC?.dispose()
    h.rtB = make(hw, hh)
    h.rtC = make(hw, hh)
  }
}

// ── 贴图 ──────────────────────────────────────────────────────────────

const LIVE_MAX = 1280

function sizeOf(src: CanvasImageSource): [number, number] {
  const s = src as { videoWidth?: number; videoHeight?: number; naturalWidth?: number; naturalHeight?: number; width?: number | SVGAnimatedLength; height?: number | SVGAnimatedLength; displayWidth?: number; displayHeight?: number }
  const w = s.videoWidth || s.naturalWidth || s.displayWidth || (typeof s.width === 'number' ? s.width : 0) || 0
  const h = s.videoHeight || s.naturalHeight || s.displayHeight || (typeof s.height === 'number' ? s.height : 0) || 0
  return [w, h]
}

/** 取一张贴图：静态的（文字、图片）按键缓存；live 的每帧拷进自己的 2D 画布再上传，这一帧没画面就沿用上一帧 */
function textureFor(h: Host, q: ArenaQuad): TexEntry | null {
  const key = q.key ?? ''
  let e = key ? h.tex.get(key) : undefined
  const src = q.src ?? null
  if (q.live) {
    if (!e) {
      const canvas = document.createElement('canvas')
      canvas.width = 2
      canvas.height = 2
      const tex = new THREE.CanvasTexture(canvas)
      tex.minFilter = THREE.LinearFilter
      tex.generateMipmaps = false
      e = { tex, canvas, w: 0, h: 0, used: h.frame, has: false }
      if (key) h.tex.set(key, e)
    }
    e.used = h.frame
    if (src) {
      const [sw, sh] = sizeOf(src)
      if (sw > 0 && sh > 0 && e.canvas) {
        const k = Math.min(1, LIVE_MAX / Math.max(sw, sh))
        const w = Math.max(2, Math.round(sw * k))
        const ht = Math.max(2, Math.round(sh * k))
        if (e.canvas.width !== w || e.canvas.height !== ht) {
          e.canvas.width = w
          e.canvas.height = ht
          e.tex.dispose()
          const tex = new THREE.CanvasTexture(e.canvas)
          tex.minFilter = THREE.LinearFilter
          tex.generateMipmaps = false
          e.tex = tex
        }
        const c2 = e.canvas.getContext('2d', { willReadFrequently: true })
        if (c2) {
          try {
            // A fresh transparent frame must not retain a previous silhouette.
            c2.clearRect(0, 0, w, ht)
            c2.drawImage(src, 0, 0, w, ht)
            e.tex.needsUpdate = true
            e.w = sw
            e.h = sh
            e.has = true
          } catch {
            // 这一帧拷不出来（视频还没解码好）：沿用上一帧
          }
        }
      }
    }
    return e.has ? e : null
  }
  if (!src) return null
  if (e && e.has) {
    e.used = h.frame
    return e
  }
  const [sw, sh] = sizeOf(src)
  if (sw <= 0 || sh <= 0) return null
  const tex = new THREE.Texture(src as TexImageSource)
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.anisotropy = Math.min(4, h.renderer.capabilities.getMaxAnisotropy())
  tex.needsUpdate = true
  const created: TexEntry = { tex, canvas: null, w: sw, h: sh, used: h.frame, has: true }
  if (key) h.tex.set(key, created)
  return created
}

/** 不用的贴图隔一阵就扔（文字一变就是新键，不扔会越攒越多） */
function sweepTextures(h: Host): void {
  if (h.frame % 60 !== 0 || h.tex.size < 160) return
  for (const [key, e] of h.tex) {
    if (h.frame - e.used > 240) {
      e.tex.dispose()
      h.tex.delete(key)
    }
  }
}

/** 某一路的画面尺寸（没拿到过画面时返回 null）：排版时按真实比例开窗 */
export function arenaLiveSize(key: string): [number, number] | null {
  const e = host?.tex.get(key)
  return e && e.has && e.w > 0 ? [e.w, e.h] : null
}

// ── 面板 ──────────────────────────────────────────────────────────────

function quadMaterial(h: Host): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: QUAD_VS,
    fragmentShader: QUAD_FS,
    glslVersion: THREE.GLSL3,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      map: { value: h.white },
      uBack: { value: h.white },
      uHasMap: { value: 0 },
      uFill: { value: new THREE.Vector4(0, 0, 0, 1) },
      uSize: { value: new THREE.Vector2(1, 1) },
      uRadius: { value: 0 },
      uPaper: { value: 0 },
      uBorder: { value: 0 },
      uBorderColor: { value: new THREE.Vector4(1, 1, 1, 0) },
      uOpacity: { value: 1 },
      uBlur: { value: 0 },
      uDim: { value: 0 },
      uUvRect: { value: new THREE.Vector4(0, 0, 1, 1) },
      uMode: { value: 0 },
      uRes: { value: new THREE.Vector2(1, 1) },
      uTint: { value: new THREE.Vector4(1, 1, 1, 0.1) },
      uSoft: { value: 10 }
    }
  })
}

function meshAt(h: Host, i: number): THREE.Mesh {
  let m = h.pool[i]
  if (!m) {
    m = new THREE.Mesh(h.geom, quadMaterial(h))
    m.frustumCulled = false
    h.pool[i] = m
  }
  return m
}

const v4 = (u: THREE.IUniform, c: Rgba | undefined, fb: Rgba): void => {
  const x = c ?? fb
    ; (u.value as THREE.Vector4).set(x[0], x[1], x[2], x[3])
}

/** 一个清单项 → 一块面板（位置、转向、大小、贴图和裁切） */
function setupMesh(h: Host, m: THREE.Mesh, q: ArenaQuad, W: number, H: number, back: THREE.Texture | null): boolean {
  const mat = m.material as THREE.ShaderMaterial
  const u = mat.uniforms
  const w = Math.max(1, q.w)
  const ht = Math.max(1, q.h)
  if (q.hud) m.position.set(q.x + w / 2, -(q.y + ht / 2), 0)
  else m.position.set(q.x, q.y, q.z ?? 0)
  m.rotation.set(q.rx ?? 0, q.ry ?? 0, q.rz ?? 0, 'YXZ')
  const pad = q.kind === 'shadow' ? (q.soft ?? 10) * 2 : 0
  m.scale.set(w + pad, ht + pad, 1)
    ; (u.uSize.value as THREE.Vector2).set(w + pad, ht + pad)
    ; (u.uRes.value as THREE.Vector2).set(W, H)
  u.uRadius.value = q.radius ?? 0
  u.uPaper.value = q.paper ?? 0
  u.uBorder.value = q.border ?? 0
  v4(u.uBorderColor, q.borderColor, [1, 1, 1, 0])
  u.uOpacity.value = q.opacity ?? 1
  u.uBlur.value = q.blur ?? 0
  u.uDim.value = q.dim ?? 0
  u.uSoft.value = q.soft ?? 10
  v4(u.uFill, q.fill, [0, 0, 0, 0])
  v4(u.uTint, q.tint, [1, 1, 1, 0.1])
  u.uMode.value = q.kind === 'glass' ? 1 : q.kind === 'shadow' ? 2 : 0
  u.uBack.value = back ?? h.white
  u.uHasMap.value = 0
  if (q.kind === 'panel' && (q.src || q.live)) {
    const e = textureFor(h, q)
    if (e) {
      u.map.value = e.tex
      u.uHasMap.value = 1
      const rect = u.uUvRect.value as THREE.Vector4
      const ia = e.w / Math.max(1, e.h)
      const pa = w / ht
      const fit = q.fit ?? 'cover'
      if (q.uv) rect.set(q.uv[0], q.uv[1], q.uv[2], q.uv[3])
      else if (fit === 'stretch') rect.set(0, 0, 1, 1)
      else if (fit === 'cover') {
        if (ia > pa) {
          const sx = pa / ia
          rect.set((1 - sx) / 2, 0, sx, 1)
        } else {
          const sy = ia / pa
          const fy = 1 - Math.min(1, Math.max(0, q.focusY ?? 0.5))
          rect.set(0, (1 - sy) * fy, 1, sy)
        }
      } else if (ia > pa) {
        const sy = ia / pa
        rect.set(0, (1 - sy) / 2, 1, sy)
      } else {
        const sx = pa / ia
        rect.set((1 - sx) / 2, 0, sx, 1)
      }
    } else if (!q.fill) {
      return false
    }
  }
  return true
}

// ── 每帧 ──────────────────────────────────────────────────────────────

/**
 * 按清单画一帧，返回渲染器自己的画布（W × H）。拿不到 WebGL2 返回 null。
 * 调用方要在同一个任务里 drawImage 走（preserveDrawingBuffer 是 false）。
 */
export function renderArena(frame: ArenaFrame): HTMLCanvasElement | null {
  const h = getHost()
  if (!h) return null
  const W = Math.max(2, Math.round(frame.W))
  const H = Math.max(2, Math.round(frame.H))
  try {
    h.frame += 1
    const r = h.renderer
    if (r.domElement.width !== W || r.domElement.height !== H) r.setSize(W, H, false)
    ensureTargets(h, W, H)
    const rtA = h.rtA as THREE.WebGLRenderTarget
    const rtB = h.rtB as THREE.WebGLRenderTarget
    const rtC = h.rtC as THREE.WebGLRenderTarget
    // 镜头：zoom 1 时 z = 0 平面上一个 W × H 的格子正好铺满
    const cam = h.camera
    const dist = H / 2 / Math.tan((ARENA_FOV * Math.PI) / 360)
    const zoom = Math.max(0.05, frame.cam.zoom)
    cam.aspect = W / H
    cam.near = Math.max(1, dist / zoom * 0.02)
    cam.far = dist / zoom * 40
    cam.position.set(frame.cam.x, frame.cam.y, dist / zoom)
    cam.rotation.set(frame.cam.tilt ?? 0, 0, 0)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    h.hudCamera.left = 0
    h.hudCamera.right = W
    h.hudCamera.top = 0
    h.hudCamera.bottom = -H
    h.hudCamera.updateProjectionMatrix()

    // 1. 背景
    const bg = frame.bg
    const bu = h.bgMat.uniforms
      ; (bu.uRes.value as THREE.Vector2).set(W, H)
      ; (bu.uCam.value as THREE.Vector2).set(frame.cam.x, frame.cam.y)
    bu.uZoom.value = zoom
    bu.uMode.value = bg.mode
      ; (bu.uColor.value as THREE.Vector3).set(...bg.color)
      ; (bu.uLine.value as THREE.Vector3).set(...bg.line)
      ; (bu.uAccent.value as THREE.Vector3).set(...bg.accent)
    bu.uDensity.value = bg.density
    bu.uOpacity.value = bg.opacity
    bu.uSpeed.value = bg.speed
    bu.uParallax.value = bg.parallax
    bu.uTime.value = bg.time
    r.setRenderTarget(rtA)
    r.setClearColor(new THREE.Color(bg.color[0], bg.color[1], bg.color[2]), 1)
    r.clear(true, true, true)
    h.fullQuad.material = h.bgMat
    r.render(h.full, h.fullCamera)

    // 2. 面板（世界里的，按 order 排）
    const items = frame.quads.map((q, i) => ({ q, i })).sort((a, b) => (a.q.order ?? 0) - (b.q.order ?? 0) || a.i - b.i)
    // 玻璃卡要取「它下面」的画面：order 比最低的那张玻璃卡低的先画、拿去模糊；玻璃卡和它上面的（卡上的字）后画
    const inWorld = items.filter((x) => !x.q.hud)
    const gmin = inWorld.reduce((m, x) => (x.q.kind === 'glass' ? Math.min(m, x.q.order ?? 0) : m), Infinity)
    const world = inWorld.filter((x) => (x.q.order ?? 0) < gmin)
    const glass = inWorld.filter((x) => (x.q.order ?? 0) >= gmin)
    const huds = items.filter((x) => x.q.hud)
    let used = 0
    const fill = (scene: THREE.Scene, list: typeof items, back: THREE.Texture | null): void => {
      scene.clear()
      for (const { q } of list) {
        const m = meshAt(h, used)
        if (!setupMesh(h, m, q, W, H, back)) continue
        used += 1
        m.renderOrder = q.order ?? 0
        scene.add(m)
      }
    }
    fill(h.main, world, null)
    r.render(h.main, cam)

    // 3. 玻璃卡：rtA 缩半 → 横竖两遍模糊 → 卡片按屏幕坐标取
    if (glass.length) {
      const radius = Math.max(0, frame.glassBlur) / 2
      const passes = radius > 18 ? 2 : 1
      let src: THREE.Texture = rtA.texture
      for (let p = 0; p < passes; p += 1) {
        const k = radius / passes / 5
        h.blurMat.uniforms.tSrc.value = src
          ; (h.blurMat.uniforms.uStep.value as THREE.Vector2).set(k / rtB.width, 0)
        h.fullQuad.material = h.blurMat
        r.setRenderTarget(rtC)
        r.render(h.full, h.fullCamera)
        h.blurMat.uniforms.tSrc.value = rtC.texture
          ; (h.blurMat.uniforms.uStep.value as THREE.Vector2).set(0, k / rtB.height)
        r.setRenderTarget(rtB)
        r.render(h.full, h.fullCamera)
        src = rtB.texture
      }
      r.setRenderTarget(rtA)
      fill(h.glass, glass, rtB.texture)
      r.render(h.glass, cam)
    }

    // 4. 收尾：运动模糊上屏，再画不随镜头动的一层
    r.setRenderTarget(null)
    r.setClearColor(0x000000, 1)
    r.clear(true, true, true)
    h.postMat.uniforms.tSrc.value = rtA.texture
      ; (h.postMat.uniforms.uDir.value as THREE.Vector2).set(frame.blurDir[0], frame.blurDir[1])
      ; (h.postMat.uniforms.uRes.value as THREE.Vector2).set(W, H)
    h.fullQuad.material = h.postMat
    r.render(h.full, h.fullCamera)
    if (huds.length) {
      fill(h.hud, huds, null)
      r.render(h.hud, h.hudCamera)
    }
    sweepTextures(h)
    return r.domElement
  } catch (error) {
    previewLog.error('effects', '「AI 剪辑大测评」舞台这一帧没画成', error)
    return null
  }
}
