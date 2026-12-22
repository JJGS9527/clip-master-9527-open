/**
 * 三维动效 的三维天体效果（fx-eb7-<天体>，效果窗口「三维动效」组）：太阳、八大行星、月球，十个。
 * 叠在任意画面上画一颗真实贴图的三维天体：光照和柔和的晨昏线、大气辉光，地球带夜面灯光和飘动的云层，土星带光环（光环挡在星体前 / 星体挡住光环后半圈、
 * 星体的影子落在光环上、光环的影子落在星体上），太阳是流动的日面 + 日冕。
 *
 * 画法：一个共用的离屏 WebGL2 画布，片元着色器逐像素做「正交视线 × 单位球」求交（所以不用网格），
 * 球面点 → 天体本地坐标（自转轴先倾斜、再按 pitch 俯仰）→ 经纬度 → 等距圆柱贴图；画好 drawImage 到本层。
 * 贴图是随包的 resources/mg/assets/planets（Solar System Scope，CC BY 4.0），目录由主进程告诉渲染进程（setPlanetTextureDir），
 * 引擎在准备遍里把用到的图先解码（eb7ImagePaths，导出会等它）。拿不到 WebGL / 图还没解好时画一个渐变球顶上，不会黑。
 */
import { boolParam, numParam as wnum, strParam as wstr } from './motionParams'
import type { Eb3EffectDef, Eb3Painter } from './fxEb3'
import { B, R, Sel, T, frameOf, sec, timeOf } from './fxWgKit'
import { backOut, c01, clamp, cubicOut } from './fxR3Kit'
import { createGlHost, type GlHost } from './gl/glContext'
import { previewLog } from './previewLog'

type Ctx = CanvasRenderingContext2D

type Body = {
  id: string
  cn: string
  en: string
  tex: string
  night?: string
  clouds?: string
  ring?: string
  /** 没有贴图时的底色 / 大气色 */
  base: string
  glow: string
  /** 默认：自转轴倾斜（度，画面里往右歪）、自转（弧度 / 秒）、俯视角（度，看见北半球多少；土星大一点露出光环） */
  tilt: number
  spin: number
  pitch: number
  /** 大气辉光默认强弱 */
  atmo: number
}

export const EB7_BODIES: ReadonlyArray<Body> = [
  { id: 'sun', cn: '太阳', en: 'THE SUN', tex: 'sun.jpg', base: '#ffb347', glow: '#ff9a3c', tilt: 7, spin: 0.05, pitch: 6, atmo: 1.2 },
  { id: 'mercury', cn: '水星', en: 'MERCURY', tex: 'mercury.jpg', base: '#9b968e', glow: '#b9b2a6', tilt: 0, spin: 0.12, pitch: 8, atmo: 0.25 },
  { id: 'venus', cn: '金星', en: 'VENUS', tex: 'venus.jpg', base: '#e6c487', glow: '#f3d29a', tilt: 3, spin: -0.08, pitch: 8, atmo: 1 },
  { id: 'earth', cn: '地球', en: 'EARTH', tex: 'earth.jpg', night: 'earth-night.jpg', clouds: 'earth-clouds.jpg', base: '#2d6bb8', glow: '#6fb6ff', tilt: 23.4, spin: 0.22, pitch: 10, atmo: 1.1 },
  { id: 'moon', cn: '月球', en: 'THE MOON', tex: 'moon.jpg', base: '#a9a9a9', glow: '#c9c9c9', tilt: 6.7, spin: 0.1, pitch: 6, atmo: 0.15 },
  { id: 'mars', cn: '火星', en: 'MARS', tex: 'mars.jpg', base: '#c1572e', glow: '#ff8a5c', tilt: 25.2, spin: 0.2, pitch: 10, atmo: 0.55 },
  { id: 'jupiter', cn: '木星', en: 'JUPITER', tex: 'jupiter.jpg', base: '#cfa57a', glow: '#e6c49a', tilt: 3.1, spin: 0.3, pitch: 6, atmo: 0.5 },
  { id: 'saturn', cn: '土星', en: 'SATURN', tex: 'saturn.jpg', ring: 'saturn-ring.png', base: '#e0c68e', glow: '#ead8a6', tilt: 26.7, spin: 0.28, pitch: 22, atmo: 0.45 },
  { id: 'uranus', cn: '天王星', en: 'URANUS', tex: 'uranus.jpg', base: '#9fd8df', glow: '#9fe6ef', tilt: 97.8, spin: -0.2, pitch: 10, atmo: 0.9 },
  { id: 'neptune', cn: '海王星', en: 'NEPTUNE', tex: 'neptune.jpg', base: '#3f63d6', glow: '#6f8dff', tilt: 28.3, spin: 0.24, pitch: 8, atmo: 0.9 }
]
const BODY_BY_ID = new Map(EB7_BODIES.map((b) => [`fx-eb7-${b.id}`, b]))
/** 土星光环内外径（星体半径的倍数） */
const RING_IN = 1.24
const RING_OUT = 2.27

const ENTRANCES: Array<[string, string]> = [
  ['grow', '由小变大弹出来'],
  ['fly', '从画面右边飞进来'],
  ['fade', '渐显'],
  ['none', '直接出现']
]

export const EB7_EFFECT_ASSETS: Eb3EffectDef[] = EB7_BODIES.map((b) => ({
  id: `fx-eb7-${b.id}`,
  name: `三维动效·三维${b.cn}（真实贴图${b.id === 'sun' ? '，流动的日面 + 日冕辉光' : b.id === 'earth' ? '，夜面城市灯光 + 飘动的云层 + 蓝色大气' : b.id === 'saturn' ? '，带阴影的光环' : '，光照 + 晨昏线 + 大气辉光'}，叠在画面上，可弹出 / 飞入 / 渐显，带名字标签）`,
  category: 'eb3',
  durationFrames: 180,
  params: [
    R('size', '大小（直径占画面高的比例）', 'transform', 0.05, 1.6, 0.005, b.id === 'saturn' ? 0.36 : 0.46),
    R('x', '水平位置（0 左 – 1 右）', 'transform', -0.5, 1.5, 0.005, 0.7),
    R('y', '竖直位置（0 上 – 1 下）', 'transform', -0.5, 1.5, 0.005, 0.47),
    // 天王星贴图几乎没有纹理，自转 / 起始经度在 960×540 上也变不出像素；太阳自己发光，不吃光照方向（参数体检 12-01）
    ...(b.id === 'uranus' ? [] : [R('spin', '自转速度（每秒转多少弧度，负数反转）', 'anim', -2, 2, 0.01, b.spin)]),
    R('tilt', '自转轴倾斜（度）', 'look', -180, 180, 0.5, b.tilt),
    R('pitch', '俯视角（度，正数看见北半球多些）', 'look', -60, 60, 0.5, b.pitch),
    ...(b.id === 'sun' ? [] : [R('light', '光从哪边来（度：0 右、90 上、180 左）', 'look', 0, 360, 1, 160), R('front', '受光面朝着镜头多少（0 侧光半个亮 – 1 正面全亮）', 'look', 0, 1, 0.01, 0.45)]),
    R('glow', '大气辉光', 'look', 0, 2.5, 0.01, b.atmo),
    ...(b.id === 'uranus' ? [] : [R('turn', '起始经度（转到哪一面朝着镜头，度）', 'look', -180, 180, 1, 0)]),
    Sel('entrance', '进场', 'anim', 'grow', ENTRANCES),
    sec(R('inSec', '进场时长', 'anim', 0, 3, 0.01, 0.8)),
    sec(R('outSec', '结尾淡出', 'anim', 0, 3, 0.01, 0.35)),
    B('label', '名字标签', 'text', true),
    T('name', '标签文字（空 = 用天体名）', ''),
    T('sub', '标签小字（空 = 英文名）', '')
  ]
}))
export const EB7_IDS: ReadonlySet<string> = new Set(EB7_EFFECT_ASSETS.map((d) => d.id))

// ── 贴图目录 ───────────────────────────────────────────────────────────

let planetDir = ''

/** 渲染进程启动时问主进程要一次（随包的 resources/mg/assets/planets） */
export function setPlanetTextureDir(dir: string | null | undefined): void {
  planetDir = typeof dir === 'string' ? dir.trim().replace(/[\\/]+$/, '') : ''
}

const texPath = (file: string | undefined): string => {
  if (!file || !planetDir) return ''
  return `${planetDir}${planetDir.includes('\\') ? '\\' : '/'}${file}`
}

/** 这条效果要预先解码的图（引擎在准备遍里解，导出会等它） */
export function eb7ImagePaths(effectId: string): string[] {
  const b = BODY_BY_ID.get(effectId)
  if (!b) return []
  return [b.tex, b.night, b.clouds, b.ring].map(texPath).filter(Boolean)
}

/** 3D 合成的内置天体模型也用这份目录 */
export function planetTexturePath(bodyId: string, which: 'tex' | 'ring' = 'tex'): string {
  const b = EB7_BODIES.find((x) => x.id === bodyId)
  return b ? texPath(which === 'ring' ? b.ring : b.tex) : ''
}

// ── WebGL ─────────────────────────────────────────────────────────────

const VS = `#version 300 es
in vec2 aPos;
out vec2 vP;
void main() { vP = aPos; gl_Position = vec4(aPos, 0.0, 1.0); }`

const FS = `#version 300 es
precision highp float;
in vec2 vP;
out vec4 outColor;
uniform sampler2D uDay; uniform sampler2D uNight; uniform sampler2D uCloud; uniform sampler2D uRing;
uniform float uHasDay; uniform float uHasNight; uniform float uHasCloud; uniform float uHasRing; uniform float uSun;
uniform vec3 uBase; uniform vec3 uGlowColor; uniform float uGlow;
uniform float uExtent; uniform float uSpin; uniform float uTilt; uniform float uPitch; uniform vec3 uL; uniform float uTime;
const float PI = 3.14159265;
mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
mat3 rotZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }
// 等距圆柱贴图取样：经度在 ±180° 接缝处用连续的那份导数，免得接缝出一条线
vec4 equi(sampler2D t, vec3 n, float spin) {
  float lon = atan(n.x, n.z) - spin;
  float u = lon / (2.0 * PI) + 0.5;
  float v = 0.5 - asin(clamp(n.y, -1.0, 1.0)) / PI;
  vec2 uv = vec2(fract(u), v);
  vec2 uv2 = vec2(fract(u + 0.5) - 0.5, v);
  vec2 dx = dFdx(uv), dy = dFdy(uv), dx2 = dFdx(uv2), dy2 = dFdy(uv2);
  if (dot(dx2, dx2) < dot(dx, dx)) dx = dx2;
  if (dot(dy2, dy2) < dot(dy, dy)) dy = dy2;
  return textureGrad(t, uv, dx, dy);
}
void main() {
  vec2 p = vP * uExtent;
  float r = length(p);
  mat3 R = rotX(uPitch) * rotZ(-uTilt);
  mat3 RT = transpose(R);
  vec3 L = normalize(uL);
  vec4 col = vec4(0.0);
  float aa = max(fwidth(r), 1e-4);
  float disk = clamp((1.0 - r) / aa + 0.5, 0.0, 1.0);
  float zS = r < 1.0 ? sqrt(1.0 - r * r) : 0.0;
  vec3 nV = vec3(p, zS);
  vec3 N = R * vec3(0.0, 1.0, 0.0);
  // ① 星体
  if (r < 1.0 + aa) {
    vec3 nP = RT * normalize(vec3(p, max(zS, 1e-3)));
    vec3 c;
    if (uSun > 0.5) {
      vec3 a = uHasDay > 0.5 ? equi(uDay, nP, uSpin).rgb : uBase;
      // 第二层按另一个速度转：两层叠着看起来日面在流动
      vec3 b = uHasDay > 0.5 ? equi(uDay, nP.yzx * vec3(1.0, 1.0, 1.0), uSpin * 1.7 + uTime * 0.02).rgb : uBase;
      c = mix(a, b, 0.35) * vec3(1.35, 1.08, 0.82);
      c *= 0.58 + 0.42 * pow(zS, 0.5);
    } else {
      vec3 day = uHasDay > 0.5 ? equi(uDay, nP, uSpin).rgb : uBase;
      float ndl = dot(nV, L);
      float lit = smoothstep(-0.14, 0.38, ndl);
      c = day * (0.045 + lit * 1.0);
      if (uHasNight > 0.5) c += equi(uNight, nP, uSpin).rgb * vec3(1.0, 0.8, 0.52) * 1.25 * (1.0 - smoothstep(-0.28, 0.08, ndl));
      if (uHasCloud > 0.5) {
        float ca = equi(uCloud, nP, uSpin * 1.08 - uTime * 0.004).r;
        c = mix(c, vec3(0.04 + lit * 1.0), ca * 0.62 * (0.2 + 0.8 * lit));
      }
      // 光环的影子落在星体上
      if (uHasRing > 0.5 && abs(dot(L, N)) > 1e-3) {
        float t = -dot(nV, N) / dot(L, N);
        if (t > 0.0) {
          float rr = length(nV + L * t);
          if (rr > ${RING_IN.toFixed(2)} && rr < ${RING_OUT.toFixed(2)}) {
            float ra = texture(uRing, vec2((rr - ${RING_IN.toFixed(2)}) / ${(RING_OUT - RING_IN).toFixed(2)}, 0.5)).a;
            c *= 1.0 - 0.65 * ra;
          }
        }
      }
      float rim = pow(1.0 - max(zS, 0.0), 3.0);
      c += uGlowColor * uGlow * 0.5 * rim * (0.12 + 0.88 * lit);
    }
    col = vec4(c, disk);
  }
  // ② 外面一圈辉光（大气 / 日冕）：只在受光的一侧亮（太阳一圈都亮）
  if (r > 1.0 - aa) {
    float k = uSun > 0.5 ? 2.2 : 9.0;
    float h = exp(-(r - 1.0) * k) * uGlow * (uSun > 0.5 ? 0.95 : 0.55);
    if (uSun < 0.5) h *= 0.15 + 0.85 * smoothstep(-0.4, 0.6, dot(normalize(p), normalize(L.xy + vec2(1e-4))));
    // 到画布边之前收到 0：不然日冕在画布边上齐刷刷断掉，看得出一块方形
    h *= 1.0 - smoothstep(uExtent * 0.62, uExtent * 0.98, r);
    vec4 g = vec4(uGlowColor, clamp(h, 0.0, 1.0));
    col = vec4(mix(g.rgb, col.rgb, col.a), col.a + g.a * (1.0 - col.a));
  }
  // ③ 光环：视线和环面的交点；在星体后面的被挡住，在前面的盖上去
  if (uHasRing > 0.5 && abs(N.z) > 1e-3) {
    float z = -(p.x * N.x + p.y * N.y) / N.z;
    vec3 q = vec3(p, z);
    float rr = length(q);
    if (rr > ${RING_IN.toFixed(2)} && rr < ${RING_OUT.toFixed(2)} && !(r < 1.0 && z < zS)) {
      vec4 rs = texture(uRing, vec2((rr - ${RING_IN.toFixed(2)}) / ${(RING_OUT - RING_IN).toFixed(2)}, 0.5));
      float b = dot(q, L);
      float cc = dot(q, q) - 1.0;
      float disc = b * b - cc;
      // 环上的点朝光源看过去被星体挡住 = 在星体的影子里（环上的点都在球外，两个交点同号，b < 0 才在前方）
      float shadow = (disc > 0.0 && b < 0.0) ? 0.22 : 1.0;
      vec3 rc = rs.rgb * (0.35 + 0.85 * abs(dot(N, L))) * shadow * 1.1;
      float ra = rs.a * 0.95;
      col = vec4(mix(col.rgb, rc, ra), ra + col.a * (1.0 - ra));
    }
  }
  outColor = col;
}`

type Gl = {
  host: GlHost
  prog: WebGLProgram
  buf: WebGLBuffer
  loc: Record<string, WebGLUniformLocation | null>
  tex: WeakMap<object, WebGLTexture>
  white: WebGLTexture
}
let glState: Gl | null | undefined

function compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type)
  if (!sh) return null
  gl.shaderSource(sh, src)
  gl.compileShader(sh)
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    previewLog.error('effects', '三维天体着色器编译失败', gl.getShaderInfoLog(sh))
    return null
  }
  return sh
}

function glOf(): Gl | null {
  if (glState && glState.host.lost()) {
    glState.host.dispose()
    glState = undefined
  }
  if (glState !== undefined) return glState
  glState = null
  if (typeof document === 'undefined') return null
  const host = createGlHost(256, 256)
  if (!host) return null
  const gl = host.gl
  const vs = compile(gl, gl.VERTEX_SHADER, VS)
  const fs = compile(gl, gl.FRAGMENT_SHADER, FS)
  const prog = gl.createProgram()
  const buf = gl.createBuffer()
  const white = gl.createTexture()
  if (!vs || !fs || !prog || !buf || !white) {
    host.dispose()
    return null
  }
  gl.attachShader(prog, vs)
  gl.attachShader(prog, fs)
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    previewLog.error('effects', '三维天体着色器链接失败', gl.getProgramInfoLog(prog))
    host.dispose()
    return null
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  gl.bindTexture(gl.TEXTURE_2D, white)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]))
  const names = ['uDay', 'uNight', 'uCloud', 'uRing', 'uHasDay', 'uHasNight', 'uHasCloud', 'uHasRing', 'uSun', 'uBase', 'uGlowColor', 'uGlow', 'uExtent', 'uSpin', 'uTilt', 'uPitch', 'uL', 'uTime']
  const loc: Record<string, WebGLUniformLocation | null> = {}
  for (const n of names) loc[n] = gl.getUniformLocation(prog, n)
  glState = { host, prog, buf, loc, tex: new WeakMap(), white }
  return glState
}

function textureOf(g: Gl, src: CanvasImageSource | null, repeat: boolean): WebGLTexture | null {
  if (!src || typeof src !== 'object') return null
  const hit = g.tex.get(src as object)
  if (hit) return hit
  const gl = g.host.gl
  const t = gl.createTexture()
  if (!t) return null
  gl.bindTexture(gl.TEXTURE_2D, t)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
  try {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src as TexImageSource)
  } catch (error) {
    previewLog.error('effects', '三维天体贴图上传失败', error)
    gl.deleteTexture(t)
    return null
  }
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  g.tex.set(src as object, t)
  return t
}

const hexRgb = (hex: string): [number, number, number] => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  const n = m ? parseInt(m[1], 16) : 0x888888
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

type Pose = { spin: number; tilt: number; pitch: number; light: number; front: number; glow: number; time: number }

/** 画一颗天体到 GL 画布（边长 px），返回那块画布；拿不到 GL 返回 null */
function renderGl(b: Body, px: number, extent: number, pose: Pose, image: (path: string) => CanvasImageSource | null): HTMLCanvasElement | null {
  const g = glOf()
  if (!g) return null
  const gl = g.host.gl
  const cv = g.host.canvas
  if (cv.width !== px || cv.height !== px) {
    cv.width = px
    cv.height = px
  }
  gl.viewport(0, 0, px, px)
  gl.clearColor(0, 0, 0, 0)
  gl.clear(gl.COLOR_BUFFER_BIT)
  gl.useProgram(g.prog)
  gl.bindBuffer(gl.ARRAY_BUFFER, g.buf)
  const aPos = gl.getAttribLocation(g.prog, 'aPos')
  gl.enableVertexAttribArray(aPos)
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)
  const bind = (unit: number, name: string, file: string | undefined, repeat: boolean, flag: string): void => {
    const t = file ? textureOf(g, image(texPath(file)), repeat) : null
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, t ?? g.white)
    gl.uniform1i(g.loc[name], unit)
    gl.uniform1f(g.loc[flag], t ? 1 : 0)
  }
  bind(0, 'uDay', b.tex, true, 'uHasDay')
  bind(1, 'uNight', b.night, true, 'uHasNight')
  bind(2, 'uCloud', b.clouds, true, 'uHasCloud')
  bind(3, 'uRing', b.ring, false, 'uHasRing')
  const DEG = Math.PI / 180
  gl.uniform1f(g.loc.uSun, b.id === 'sun' ? 1 : 0)
  gl.uniform3fv(g.loc.uBase, hexRgb(b.base))
  gl.uniform3fv(g.loc.uGlowColor, hexRgb(b.glow))
  gl.uniform1f(g.loc.uGlow, pose.glow)
  gl.uniform1f(g.loc.uExtent, extent)
  gl.uniform1f(g.loc.uSpin, pose.spin)
  gl.uniform1f(g.loc.uTilt, pose.tilt * DEG)
  gl.uniform1f(g.loc.uPitch, pose.pitch * DEG)
  // 光的方向：画面里 light 度的方向，front 决定朝着镜头多少（0 = 侧光，1 = 正面）
  const side = Math.sqrt(Math.max(0, 1 - pose.front * pose.front))
  gl.uniform3f(g.loc.uL, Math.cos(pose.light * DEG) * side, Math.sin(pose.light * DEG) * side, pose.front)
  gl.uniform1f(g.loc.uTime, pose.time)
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  return cv
}

/** 没有 GL 时：渐变球 + （土星）一圈椭圆环 */
function paintFallback(ctx: Ctx, b: Body, cx: number, cy: number, rad: number, light: number): void {
  const DEG = Math.PI / 180
  const lx = cx + Math.cos(light * DEG) * rad * 0.45
  const ly = cy - Math.sin(light * DEG) * rad * 0.45
  if (b.ring) {
    ctx.save()
    ctx.strokeStyle = 'rgba(226,206,160,0.8)'
    ctx.lineWidth = rad * 0.32
    ctx.beginPath()
    ctx.ellipse(cx, cy, rad * 1.75, rad * 0.5, -0.35, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
  }
  const g = ctx.createRadialGradient(lx, ly, rad * 0.1, cx, cy, rad)
  g.addColorStop(0, b.id === 'sun' ? '#fff3c4' : '#ffffff')
  g.addColorStop(0.25, b.base)
  g.addColorStop(1, b.id === 'sun' ? '#e0661c' : 'rgba(0,0,0,0.92)')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(cx, cy, rad, 0, Math.PI * 2)
  ctx.fill()
}

// ── 主画法 ───────────────────────────────────────────────────────────

const paintPlanet: Eb3Painter = (work, ctx, _box, item, v, tools) => {
  const b = BODY_BY_ID.get(item.id)
  if (!b) return
  const { W, H } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.1, item.duration ?? 6)
  const inSec = clamp(wnum(v, 'inSec', 0.8), 0, 3)
  const outSec = clamp(wnum(v, 'outSec', 0.35), 0, 3)
  const ent = wstr(v, 'entrance', 'grow')
  const k = inSec > 0 ? c01(t / inSec) : 1
  let scale = 1
  let alpha = outSec > 0 ? c01((dur - t) / outSec) : 1
  let dx = 0
  if (ent === 'grow') scale = Math.max(0, backOut(k, 1.6))
  else if (ent === 'fly') dx = (1 - cubicOut(k)) * W * 0.75
  else if (ent === 'fade') alpha *= cubicOut(k)
  if (alpha <= 0.002 || scale <= 0.002) return
  const D = clamp(wnum(v, 'size', 0.46), 0.05, 1.6) * H * scale
  const cx = wnum(v, 'x', 0.7) * W + dx
  const cy = wnum(v, 'y', 0.47) * H
  const extent = b.ring ? RING_OUT * 1.04 : b.id === 'sun' ? 1.9 : 1.32
  const DEG = Math.PI / 180
  const pose: Pose = {
    spin: wnum(v, 'turn', 0) * DEG + t * wnum(v, 'spin', b.spin),
    tilt: wnum(v, 'tilt', b.tilt),
    pitch: wnum(v, 'pitch', b.pitch),
    light: wnum(v, 'light', 160),
    front: clamp(wnum(v, 'front', 0.45), 0, 1),
    glow: clamp(wnum(v, 'glow', b.atmo), 0, 2.5),
    time: t
  }
  const side = Math.round(clamp(D * extent, 8, 1600))
  ctx.save()
  ctx.globalAlpha *= alpha
  const cv = renderGl(b, side, extent, pose, tools.image)
  if (cv) ctx.drawImage(cv, cx - side / 2, cy - side / 2, side, side)
  else paintFallback(ctx, b, cx, cy, D / 2, pose.light)
  if (boolParam(v, 'label', true)) {
    const name = wstr(v, 'name', '').trim() || b.cn
    const sub = wstr(v, 'sub', '').trim() || b.en
    const fs = clamp(D * 0.13, H * 0.024, H * 0.075)
    const ty = cy + D / 2 * (b.ring ? 1.25 : 1.0) + fs * 0.9
    const la = ent === 'none' ? 1 : c01((t - inSec * 0.6) / 0.35)
    if (la > 0) {
      ctx.globalAlpha *= la
      ctx.textAlign = 'center'
      ctx.textBaseline = 'alphabetic'
      ctx.shadowColor = 'rgba(0,0,0,0.75)'
      ctx.shadowBlur = fs * 0.4
      ctx.fillStyle = '#ffffff'
      ctx.font = `900 ${Math.round(fs)}px "Noto Sans SC","Source Han Sans SC","Microsoft YaHei",sans-serif`
      ctx.fillText(name, cx, ty + (1 - la) * fs * 0.4)
      ctx.font = `700 ${Math.round(fs * 0.38)}px "Bahnschrift","DIN Alternate","Consolas",monospace`
      ctx.fillStyle = 'rgba(200,220,255,0.8)'
      const letters = sub.split('').join(String.fromCharCode(8202))
      ctx.fillText(letters, cx, ty + fs * 0.62 + (1 - la) * fs * 0.4)
    }
  }
  ctx.restore()
}

export const EB7_PAINTERS: Record<string, Eb3Painter> = Object.fromEntries(EB7_EFFECT_ASSETS.map((d) => [d.id, paintPlanet]))

/** 效果面板缩略图：深空底 + 渐变球（土星带环）+ 名字 */
export function paintEb7Thumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  const b = BODY_BY_ID.get(id)
  if (!b) return false
  const S = Math.min(width, height)
  ctx.save()
  ctx.fillStyle = '#04060f'
  ctx.fillRect(0, 0, width, height)
  for (let i = 0; i < 40; i++) {
    const x = ((Math.sin(i * 91.7) + 1) / 2) * width
    const y = ((Math.sin(i * 47.3 + 2) + 1) / 2) * height
    ctx.fillStyle = `rgba(220,230,255,${0.25 + ((i * 37) % 10) / 20})`
    ctx.fillRect(x, y, 1.2, 1.2)
  }
  const rad = S * (b.ring ? 0.2 : 0.28)
  paintFallback(ctx, b, width / 2, height * 0.44, rad, 150)
  ctx.textAlign = 'center'
  ctx.fillStyle = '#ffffff'
  ctx.font = `900 ${Math.round(S * 0.13)}px "Microsoft YaHei",sans-serif`
  ctx.fillText(b.cn, width / 2, height * 0.9)
  ctx.restore()
  return true
}
