/**
 * 书本开场的 WebGL2 渲染器：一本真实材质的 3D 书（皮革 / 布面 / 牛皮纸…程序化纹理 + 法线凹凸 + 烫金高光），
 * 封面绕书脊翻开、书页带卷曲地翻过去、方向光阴影（阴影贴图）、桌面接触阴影，镜头按 bookTimeline 推拉。
 * 片段这一帧的画面（engine 已经画在 work 里）当纹理贴进目标页的视频框 —— 视频就像印在纸上。
 *
 * 和 gl/glContext 一样的约束：拿不到 WebGL2、着色器编不过、上下文丢失、结果取不回 Canvas2D，
 * 一律返回 null，由调用方走 Canvas2D 兜底（bookArt.paintBook2d），绝不黑屏。
 * 整个模块只有一个上下文（预览和导出共用）：Chromium 同时活着的 WebGL 上下文有上限。
 */
import { previewLog } from '../previewLog'
import { strParam, type MotionValues } from '../motionParams'
import {
  bookArtKey,
  bookMaterialOf,
  buildBookArt,
  deskOf,
  foilColorOf,
  INK,
  paperColorOf,
  type BookArt
} from './bookArt'
import {
  bookSceneAt,
  BOOK_FOV,
  smooth,
  type BookLayout,
  type BookScene,
  type BookTimeline,
  type FrameFit
} from './bookTimeline'

import { EffectMembers, rgbOf } from '../effectMembers'
import type { ObjectChange } from '../objectLayers'
import { bookTimes, editBookCamera } from './bookParts'

type GL = WebGL2RenderingContext
type V3 = [number, number, number]
type Mat4 = Float32Array

// ── 小数学 ────────────────────────────────────────────────────────────

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}

function perspective(fovy: number, aspect: number, near: number, far: number): Mat4 {
  const t = 1 / Math.tan(fovy / 2)
  const nf = 1 / (near - far)
  return new Float32Array([t / aspect, 0, 0, 0, 0, t, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0])
}

function ortho(l: number, r: number, b: number, t: number, n: number, f: number): Mat4 {
  return new Float32Array([2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, -2 / (f - n), 0, -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1])
}

function lookAt(eye: V3, target: V3, up: V3): Mat4 {
  const z = norm(sub(eye, target))
  const x = norm(cross(up, z))
  const y = cross(z, x)
  return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1])
}

function mul(a: Mat4, b: Mat4): Mat4 {
  const o = new Float32Array(16)
  for (let c = 0; c < 4; c += 1) {
    for (let r = 0; r < 4; r += 1) {
      let s = 0
      for (let k = 0; k < 4; k += 1) s += a[k * 4 + r] * b[c * 4 + k]
      o[c * 4 + r] = s
    }
  }
  return o
}

const IDENTITY: Mat4 = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])

/** 绕 y 轴转 -θ（书脊方向）再平移：封面 / 合书时的书页刚体变换 */
function hingeMatrix(theta: number, hx: number, hz: number): Mat4 {
  const c = Math.cos(theta)
  const s = Math.sin(theta)
  // R_y(-θ)：x̂ → (cosθ, 0, sinθ)，ẑ → (-sinθ, 0, cosθ)
  return new Float32Array([c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, hx, 0, hz, 1])
}

function partMatrix(base:Mat4, e:ObjectChange):Mat4 {
  if (!e.x&&!e.y&&!e.z&&!e.tilt&&!e.turn&&!e.angle&&e.size==null) return base
  const s=e.size??1
  const tx = new DOMMatrix().translate(e.x??0,-(e.y??0),e.z??0)
    .rotate(e.tilt??0,e.turn??0,-(e.angle??0)).scale(s,s,s)
  return mul(tx.toFloat32Array(),base)
}

function normalMat(m: Mat4): Float32Array {
  // 只有刚体变换（旋转 + 平移），法线矩阵就是左上 3×3
  return new Float32Array([m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]])
}

// ── 网格 ──────────────────────────────────────────────────────────────

/** 顶点：位置 3 + 法线 3 + uv 2 + 切线 3 */
const STRIDE = 11

type Mesh = { vao: WebGLVertexArrayObject; vbo: WebGLBuffer; ibo: WebGLBuffer; count: number }

class MeshBuilder {
  v: number[] = []
  i: number[] = []
  /** 一个面：从法线那一侧看，right / up 定方向；uv 左上 (0,0)、右下 (1,1) */
  face(center: V3, n: V3, up: V3, hr: number, hu: number, uv: [number, number, number, number] = [0, 0, 1, 1]): this {
    const r = cross(up, n)
    const tl = add(sub(center, scale(r, hr)), scale(up, hu))
    const tr = add(add(center, scale(r, hr)), scale(up, hu))
    const br = sub(add(center, scale(r, hr)), scale(up, hu))
    const bl = sub(sub(center, scale(r, hr)), scale(up, hu))
    const base = this.v.length / STRIDE
    const push = (p: V3, u: number, w: number): void => {
      this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], u, w, r[0], r[1], r[2])
    }
    push(tl, uv[0], uv[1])
    push(tr, uv[2], uv[1])
    push(br, uv[2], uv[3])
    push(bl, uv[0], uv[3])
    this.i.push(base, base + 3, base + 2, base, base + 2, base + 1)
    return this
  }
}

function uploadMesh(gl: GL, verts: Float32Array, idx: Uint16Array, dynamic = false): Mesh | null {
  const vao = gl.createVertexArray()
  const vbo = gl.createBuffer()
  const ibo = gl.createBuffer()
  if (!vao || !vbo || !ibo) return null
  gl.bindVertexArray(vao)
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo)
  gl.bufferData(gl.ARRAY_BUFFER, verts, dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo)
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW)
  const b = STRIDE * 4
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, b, 0)
  gl.enableVertexAttribArray(1)
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, b, 12)
  gl.enableVertexAttribArray(2)
  gl.vertexAttribPointer(2, 2, gl.FLOAT, false, b, 24)
  gl.enableVertexAttribArray(3)
  gl.vertexAttribPointer(3, 3, gl.FLOAT, false, b, 32)
  gl.bindVertexArray(null)
  return { vao, vbo, ibo, count: idx.length }
}

function buildMesh(gl: GL, mb: MeshBuilder): Mesh | null {
  return uploadMesh(gl, new Float32Array(mb.v), new Uint16Array(mb.i))
}

const SHEET_NU = 48
const SHEET_NV = 2

/** 翻页的网格索引（顶点每帧重算，索引固定） */
function sheetIndices(): Uint16Array {
  const out: number[] = []
  const row = SHEET_NV + 1
  for (let iu = 0; iu < SHEET_NU; iu += 1) {
    for (let iv = 0; iv < SHEET_NV; iv += 1) {
      const v00 = iu * row + iv
      const v01 = v00 + 1
      const v10 = v00 + row
      const v11 = v10 + 1
      out.push(v00, v01, v11, v00, v11, v10)
    }
  }
  return new Uint16Array(out)
}

/**
 * 一页纸的形状：从书脊（x = 0，高 hz）出发，沿纸宽每一小段的角度 φ(s)，积分出截面曲线。
 * angle(s) 给出弧长 s 处的角度（0 = 平躺在右边，π = 平躺在左边）。正面法线 (-sinφ, 0, cosφ)。
 */
function sheetVertices(L: BookLayout, hz: number, angle: (s: number) => number, out: Float32Array): void {
  const S = L.gutter + L.pageW
  const ds = S / SHEET_NU
  let x = 0
  let z = hz
  const row = SHEET_NV + 1
  for (let iu = 0; iu <= SHEET_NU; iu += 1) {
    const s = iu * ds
    const phi = angle(s)
    const c = Math.cos(phi)
    const sn = Math.sin(phi)
    const u = (s - L.gutter) / L.pageW
    for (let iv = 0; iv <= SHEET_NV; iv += 1) {
      const k = (iu * row + iv) * STRIDE
      const v = iv / SHEET_NV
      out[k] = x
      out[k + 1] = L.pageH / 2 - v * L.pageH
      out[k + 2] = z
      out[k + 3] = -sn
      out[k + 4] = 0
      out[k + 5] = c
      out[k + 6] = u
      out[k + 7] = v
      out[k + 8] = c
      out[k + 9] = 0
      out[k + 10] = sn
    }
    // 积分到下一个采样点（取这一段中点的角度）
    const mid = angle(Math.min(S, s + ds / 2))
    x += ds * Math.cos(mid)
    z += ds * Math.sin(mid)
  }
}

// ── 着色器 ────────────────────────────────────────────────────────────

const VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;
layout(location = 3) in vec3 aTangent;
uniform mat4 uModel;
uniform mat3 uNormalMat;
uniform mat4 uViewProj;
uniform mat4 uLightVP;
out vec3 vWorld;
out vec3 vNormal;
out vec2 vUv;
out vec4 vLight;
out vec3 vTangent;
void main() {
  vec4 w = uModel * vec4(aPos, 1.0);
  vWorld = w.xyz;
  vNormal = uNormalMat * aNormal;
  vTangent = uNormalMat * aTangent;
  vUv = aUv;
  vLight = uLightVP * w;
  gl_Position = uViewProj * w;
}`

const DEPTH_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
uniform mat4 uModel;
uniform mat4 uLightVP;
void main() { gl_Position = uLightVP * uModel * vec4(aPos, 1.0); }`

const DEPTH_FRAG = `#version 300 es
precision mediump float;
void main() {}`

/**
 * 片段着色器按「封面材质 × 桌面」编成变体（MAT / DESK 编译期常量），只编用到的那一种。
 *
 * 原来是一个把七种材质、五种桌面全塞进去的大着色器：凹凸用三次取样差分、阴影 25 次比较取样还在每个
 * lightIt 里各内联一遍 —— ANGLE 在 D3D11 上编它要 17 秒（首帧卡死）。现在：
 * - 凹凸用屏幕导数（Mikkelsen 2010），高度场每像素只算一次；
 * - 阴影每像素只算一次（gSh），用 textureLod 取样（不要梯度，编译器不用把循环摊开）；
 * - 细纹按像素覆盖的世界尺寸淡掉（aaK），远景不闪、不起噪点。
 */
const FRAG_BODY = `
in vec3 vWorld;
in vec3 vNormal;
in vec2 vUv;
in vec4 vLight;
in vec3 vTangent;
out vec4 outColor;

uniform int uSurf;
uniform vec3 uBase;
uniform vec3 uBase2;
uniform float uSpec;
uniform float uShin;
uniform vec3 uDeskA;
uniform vec3 uDeskB;
uniform vec3 uFoil;
uniform int uFoilMode;
uniform vec3 uPaper;
uniform vec3 uInk;
uniform int uAged;
uniform sampler2D uTex;
uniform sampler2D uTexBack;
uniform int uTwoSided;
uniform sampler2D uVideo;
uniform int uHasVideo;
uniform vec4 uVideoRect;
uniform vec4 uVideoUv;
uniform vec4 uPart;
uniform vec2 uVideoPose;
uniform bool uTintedInk;
uniform float uClarity;
uniform vec2 uSize;
uniform int uGutter;
uniform float uSpineU;
uniform vec4 uLabel;
uniform vec3 uLabelColor;
uniform vec3 uLightDir;
uniform vec3 uLightPos;
uniform vec3 uLightColor;
uniform vec3 uSky;
uniform vec3 uGround;
uniform vec3 uCamPos;
uniform sampler2DShadow uShadow;
uniform float uShadowTexel;
uniform vec4 uFoot;
uniform vec4 uFoot2;
uniform sampler2D uNoise;

float gSh = 1.0;
float gFw = 0.001;

// 噪声都从一张 256×256 的随机数贴图里取（种子固定，预览和导出、每台机器都一样）：
// 值噪声一次双线性取样就是一个格子的四角插值（取样点挪到 texel 中心 + smoothstep 重映射），
// 比现算哈希省下大半条指令 —— D3D 编译器编这种长着色器的耗时大致跟指令数走
float hash12(vec2 p) { return texelFetch(uNoise, ivec2(mod(floor(p), 256.0)), 0).b; }
vec2 hash22(vec2 p) { return texelFetch(uNoise, ivec2(mod(floor(p), 256.0)), 0).ga; }
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return textureLod(uNoise, (i + f + 0.5) / 256.0, 0.0).r;
}
float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    s += a * vnoise(p);
    p = p * 2.03 + vec2(17.1, 9.7);
    a *= 0.5;
  }
  return s / 0.9375;
}
vec2 worley(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float d1 = 8.0;
  float d2 = 8.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 r = g + hash22(i + g) - f;
      float d = dot(r, r);
      d2 = d < d1 ? d1 : min(d2, d);
      d1 = min(d1, d);
    }
  }
  return sqrt(vec2(d1, d2));
}
vec3 toLinear(vec3 c) { return pow(max(c, vec3(0.0)), vec3(2.2)); }
float sdBox(vec2 p, vec4 r) {
  vec2 c = (r.xy + r.zw) * 0.5;
  vec2 hs = abs(r.zw - r.xy) * 0.5;
  vec2 d = abs(p - c) - hs;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}
/** 每单位 freq 个周期的细纹在这个像素上还分不分得清：1 清楚 … 0 糊了（淡掉，远景不闪） */
float aaK(float freq) { return 1.0 - smoothstep(0.3, 0.85, freq * gFw); }
/** 一条线：到中心线的距离 d、半宽 hw（世界单位），按像素宽 px 抗锯齿；比像素还细的线按覆盖率变淡，不闪 */
float lineAA(float d, float hw, float px) {
  float w = max(hw, px * 0.5);
  return (1.0 - smoothstep(w - px * 0.5, w + px * 0.5, d)) * min(1.0, hw / (px * 0.5));
}

/** 高度场（世界单位）→ 凹凸法线：屏幕导数版（Mikkelsen 2010），高度每像素只取一次 */
vec3 bumpN(vec3 N, float h) {
  vec3 dpx = dFdx(vWorld);
  vec3 dpy = dFdy(vWorld);
  float dhx = dFdx(h);
  float dhy = dFdy(h);
  vec3 r1 = cross(dpy, N);
  vec3 r2 = cross(N, dpx);
  float det = dot(dpx, r1);
  vec3 grad = sign(det) * (dhx * r1 + dhy * r2);
  vec3 n = abs(det) * N - grad;
  return dot(n, n) > 1e-24 ? normalize(n) : N;
}

/** 平纹布：经纬线一上一下交错，线粗细沿纱线方向有起伏（竹节纱） */
float clothH(vec2 p, float n) {
  vec2 q = p * n;
  vec2 ci = floor(q);
  vec2 f = fract(q);
  float over = mod(ci.x + ci.y, 2.0);
  float warp = sin(f.x * 3.14159);
  float weft = sin(f.y * 3.14159);
  float slubU = 0.75 + 0.5 * vnoise(vec2(ci.x * 0.37, q.y * 0.05));
  float slubV = 0.75 + 0.5 * vnoise(vec2(q.x * 0.05, ci.y * 0.37));
  return mix(weft * slubV, warp * slubU, over);
}

struct MatS { vec3 alb; float h; float spec; float shin; float sheen; };

/** 封面材质（编译期只留一种）。h：0..1 的相对高度，调用方乘凹凸幅度 */
MatS coverMat(vec2 p, vec2 uv) {
  MatS m;
  vec3 base = toLinear(uBase);
  vec3 base2 = toLinear(uBase2);
  m.spec = uSpec;
  m.shin = uShin;
  m.sheen = 0.0;
  float edge = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
#if MAT == 0
  // 荔枝纹皮：Worley 细胞一颗颗鼓包、细胞边是褶缝；远了鼓包淡成均匀的皮色
  float k = aaK(125.0);
  vec2 w = worley(p * 125.0);
  float pebble = smoothstep(0.0, 0.36, w.y - w.x);
  float broad = fbm(p * 2.2 + 3.1);
  float crease = (1.0 - pebble) * k;
  vec3 c = mix(base, base2, 0.3 * crease + 0.12) * (0.84 + 0.3 * broad);
  float wear = (1.0 - smoothstep(0.0, 0.03, edge)) * (0.5 + 0.5 * vnoise(p * 30.0));
  m.alb = mix(c, c * 1.45 + 0.012, wear * 0.4);
  // 鼓包的凹凸比颜色更早淡掉：法线是按 2×2 像素算的，鼓包只有几个像素大时会成一格格的噪点
  float kb = aaK(125.0 * 2.2);
  m.h = pebble * kb * 0.55 + fbm(p * 9.0) * 0.25;
  m.spec = uSpec * (0.5 + 0.5 * mix(0.55, pebble, k));
  m.sheen = 0.06;
#elif MAT == 1
  float k = aaK(230.0);
  float c = clothH(p, 230.0);
  m.h = c * k;
  m.alb = base * (0.8 + 0.3 * mix(0.5, c, k)) * (0.9 + 0.16 * fbm(p * 3.0));
  m.sheen = 0.35;
#elif MAT == 2
  float k = aaK(120.0);
  float c = clothH(p, 120.0);
  m.h = c * k * 0.8 + fbm(p * 40.0) * 0.2;
  m.alb = mix(base2, base, 0.35 + 0.65 * mix(0.5, c, k)) * (0.92 + 0.12 * fbm(p * 5.0));
  m.sheen = 0.3;
#elif MAT == 3
  float fib = fbm(vec2(p.x * 14.0, p.y * 60.0));
  float speck = step(0.986, hash12(floor(p * 700.0))) * aaK(700.0);
  m.h = fib * 0.5 * aaK(60.0) + vnoise(p * 300.0) * 0.3 * aaK(300.0);
  m.alb = mix(base2, base, 0.55 + 0.45 * fib) * (1.0 - speck * 0.4);
#elif MAT == 4
  // 大理石纹纸：深藏青石底（云雾状深浅）+ 金色石纹 + 细支纹，金纹是烫上去的、带金属光。
  // 石纹 = 扭曲噪声场的等值线：沿纹方向低频、横跨方向高频（斜着拉长），是一条条长纹，不是一圈圈地形图。
  // 线宽 = 到等值线的世界距离（场值差 ÷ 梯度）：梯度用世界坐标里的有限差分算（平滑），
  // 不用 fwidth —— D3D 上导数按 2×2 像素块算，拿它换算距离，纹边会成一格格的锯齿
  vec2 q = p * 1.5;
  vec2 w = vec2(fbm(q * 0.9 + 2.3), fbm(q * 0.9 + 7.9)) - 0.5;
  vec2 dA = vec2(0.82, 0.57) * 0.55;
  vec2 dB = vec2(-0.57, 0.82) * 1.9;
  vec2 a = vec2(dot(q, dA), dot(q, dB)) + w * 2.2;
  float f1 = fbm(a);
  float fx = (fbm(a + vec2(0.03, 0.0)) - f1) / 0.03;
  float fy = (fbm(a + vec2(0.0, 0.03)) - f1) / 0.03;
  // 场对世界坐标的梯度（扭曲项的导数忽略：只影响线宽，正好让纹粗细有点变化）
  float gl = max(length((dA * fx + dB * fy) * 1.5), 0.05);
  float px = gFw * 0.7;
  float d1 = abs(f1 - 0.5) / gl;
  float wid = 0.0016 + 0.0042 * vnoise(q * 2.6 + 1.7);
  float vein = lineAA(d1, wid, px) * (0.35 + 0.65 * smoothstep(0.25, 0.65, vnoise(q * 1.7 + 9.0)));
  // 主纹两侧的颜料晕开
  float halo = exp(-d1 / 0.018) * 0.24;
  // 支纹：同一个场加一点高频扰动，从主纹旁边岔出去又并回来；细、淡，只在一部分区域有
  float f2 = f1 + (fbm(a * 2.7 + 5.0) - 0.5) * 0.3;
  float hair = lineAA(abs(f2 - 0.5) / gl, 0.0007, px) * smoothstep(0.3, 0.65, vnoise(q * 1.3 + 5.0));
  float cloud = fbm(q * 2.1 + w * 1.7 + 4.0);
  vec3 stone = base * (0.72 + 0.5 * cloud);
  stone = mix(stone, base * 1.75 + vec3(0.012, 0.014, 0.02), smoothstep(0.6, 0.86, cloud) * 0.32);
  vec3 gold = base2 * (0.86 + 0.28 * vnoise(q * 11.0));
  vec3 c = mix(stone, mix(stone, gold, 0.45), halo);
  c = mix(c, mix(stone, gold * 1.05, 0.7), hair);
  c = mix(c, gold, vein);
  m.alb = c;
  float metal = max(vein, hair * 0.5);
  m.spec = mix(uSpec, 0.75, metal);
  m.shin = mix(uShin, 110.0, metal);
  // 烫金纹略高出纸面一点（字边那道压痕斜边同理）
  m.h = vnoise(p * 400.0) * 0.12 * aaK(400.0) + metal * 0.35;
#elif MAT == 5
  float k = aaK(160.0);
  vec3 c = base * (0.8 + 0.3 * mix(0.5, clothH(p, 160.0), k));
  float stain = smoothstep(0.5, 0.8, fbm(p * 1.6 + 7.0));
  c = mix(c, base2, stain * 0.55);
  float wear = (1.0 - smoothstep(0.0, 0.05, edge)) * (0.4 + 0.6 * vnoise(p * 24.0));
  m.alb = mix(c, c * 1.7 + 0.03, wear * 0.55);
  m.h = clothH(p, 160.0) * 0.7 * k + fbm(p * 6.0) * 0.3;
  m.sheen = 0.2;
#else
  // 精装白封：铜版纸面 + 中下部一条色带
  float band = smoothstep(0.695, 0.7, uv.y) * (1.0 - smoothstep(0.78, 0.785, uv.y));
  m.alb = mix(base, base2, band) * (0.97 + 0.04 * fbm(p * 20.0));
  m.h = vnoise(p * 500.0) * 0.08 * aaK(500.0);
#endif
  return m;
}

struct DeskS { vec3 alb; float h; float spec; float shin; float sheen; };

/** 桌面（编译期只留一种）。h：世界单位的高度 */
DeskS deskMat(vec2 p) {
  DeskS d;
  vec3 A = toLinear(uDeskA);
  vec3 B = toLinear(uDeskB);
#if DESK <= 1
  // 木桌：一块块拼板（宽 0.62），纹理顺着 x：年轮带 + 晚材细线 + 顺纹导管 + 板缝，每块板色调略不同
  float pw = 0.62;
  float row = floor(p.y / pw);
  float rnd = hash12(vec2(row, 7.3));
  vec2 q = vec2(p.x + rnd * 37.0, p.y - row * pw);
  float warp = fbm(vec2(q.x * 0.3, q.y * 2.0 + rnd * 11.0)) * 0.5 + 0.18 * sin(q.x * 0.7 + rnd * 6.28);
  float ring = (q.y + warp * 0.28) * 14.0;
  float g = fract(ring);
  float kR = aaK(28.0);
  float late = smoothstep(0.62, 0.9, g) * (1.0 - smoothstep(0.9, 1.0, g));
  float band = 0.5 + 0.5 * sin(ring * 6.2832);
  float kP = aaK(220.0);
  float pore = smoothstep(0.66, 0.92, vnoise(vec2(q.x * 7.0, q.y * 220.0))) * kP;
  float fy = fract(p.y / pw);
  float sw = 0.0022 / pw;
  float seam = 1.0 - smoothstep(sw * 0.5, sw * 1.5 + gFw / pw, min(fy, 1.0 - fy));
  float tone = 0.88 + 0.22 * rnd + 0.1 * fbm(q * vec2(0.4, 3.0));
  vec3 c = mix(A, B, clamp(0.1 + 0.26 * band * kR + 0.42 * late * kR, 0.0, 1.0)) * tone;
  c *= 1.0 - 0.2 * pore;
  c *= 1.0 - 0.55 * seam;
  d.alb = c;
  d.h = -late * 0.00006 * kR - pore * 0.00004 - seam * 0.0004;
  d.spec = DESK == 0 ? 0.13 : 0.18;
  d.shin = 26.0;
  d.sheen = 0.0;
#elif DESK == 2
  float k = aaK(60.0);
  float c = clothH(p, 60.0);
  d.alb = A * (0.86 + 0.24 * mix(0.5, c, k)) * (0.95 + 0.1 * fbm(p * 4.0));
  d.h = c * k * 0.00025;
  d.spec = 0.03;
  d.shin = 6.0;
  d.sheen = 0.3;
#elif DESK == 3
  // 白色大理石台面：浅灰云雾 + 斜向灰色石纹 + 细支纹（和大理石纹纸同一个做法：到等值线的世界距离定线宽）
  vec2 q = p * 0.9;
  vec2 w = vec2(fbm(q * 0.8 + 1.1), fbm(q * 0.8 + 6.4)) - 0.5;
  vec2 dA = vec2(0.86, 0.5) * 0.5;
  vec2 dB = vec2(-0.5, 0.86) * 1.7;
  vec2 a = vec2(dot(q, dA), dot(q, dB)) + w * 2.4;
  float f1 = fbm(a);
  float fx = (fbm(a + vec2(0.03, 0.0)) - f1) / 0.03;
  float fy = (fbm(a + vec2(0.0, 0.03)) - f1) / 0.03;
  float gl = max(length((dA * fx + dB * fy) * 0.9), 0.05);
  float px = gFw * 0.7;
  float d1 = abs(f1 - 0.5) / gl;
  float vein = lineAA(d1, 0.002 + 0.005 * vnoise(q * 2.0 + 3.0), px) * (0.4 + 0.6 * smoothstep(0.25, 0.65, vnoise(q * 1.5 + 2.0)));
  float halo = exp(-d1 / 0.03) * 0.35;
  float f2 = f1 + (fbm(a * 2.6 + 7.0) - 0.5) * 0.32;
  float hair = lineAA(abs(f2 - 0.5) / gl, 0.0008, px) * smoothstep(0.3, 0.6, vnoise(q * 1.2 + 8.0));
  float cloud = fbm(q * 1.7 + w * 1.5 + 2.0);
  vec3 c = A * (0.94 + 0.08 * cloud);
  c = mix(c, mix(A, B, 0.45), halo * 0.5);
  c = mix(c, B, max(vein * 0.85, hair * 0.45));
  d.alb = c;
  d.h = 0.0;
  d.spec = 0.45;
  d.shin = 90.0;
  d.sheen = 0.0;
#else
  d.alb = A * (0.9 + 0.12 * fbm(p * 6.0));
  d.h = vnoise(p * 300.0) * 0.00003 * aaK(300.0);
  d.spec = 0.08;
  d.shin = 14.0;
  d.sheen = 0.0;
#endif
  return d;
}

const vec2 PD[8] = vec2[8](
  vec2(-0.613, 0.354), vec2(0.271, 0.762), vec2(0.835, -0.153), vec2(-0.118, -0.864),
  vec2(-0.902, -0.271), vec2(0.497, 0.083), vec2(-0.205, 0.312), vec2(0.341, -0.512)
);

float shadowAt(vec3 Ng) {
  vec3 c = vLight.xyz / vLight.w * 0.5 + 0.5;
  if (c.x <= 0.0 || c.x >= 1.0 || c.y <= 0.0 || c.y >= 1.0 || c.z >= 1.0) return 1.0;
  float ndl = max(dot(Ng, normalize(uLightDir)), 0.0);
  float ref = c.z - (0.0006 + 0.0018 * (1.0 - ndl));
  float s = textureLod(uShadow, vec3(c.xy, ref), 0.0);
  for (int i = 0; i < 8; i++) s += textureLod(uShadow, vec3(c.xy + PD[i] * uShadowTexel * 2.4, ref), 0.0);
  return s / 9.0;
}

vec3 lightIt(vec3 alb, vec3 N, float spec, float shin, vec3 specCol, float sheen, float ao) {
  vec3 V = normalize(uCamPos - vWorld);
  // 主光是左上方一盏台灯（点光源）：光的方向在书面上慢慢变，皮面 / 烫金的高光会随位置走，近灯的一侧亮一点
  vec3 Lv = uLightPos - vWorld;
  float dl = length(Lv);
  vec3 L = Lv / dl;
  float ndl = max(dot(N, L), 0.0);
  vec3 H = normalize(L + V);
  float hemi = 0.5 + 0.5 * N.z;
  vec3 amb = mix(uGround, uSky, hemi) * ao;
  float spot = 1.0 - 0.22 * smoothstep(0.8, 2.8, length(vWorld.xy - vec2(0.05, 0.02)));
  vec3 lc = uLightColor * spot * pow(length(uLightPos) / dl, 1.2);
  vec3 col = alb * (amb + lc * ndl * gSh * mix(1.0, ao, 0.5));
  float sp = pow(max(dot(N, H), 0.0), shin) * spec * (shin + 8.0) / 25.0 * gSh;
  col += specCol * sp * lc;
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * sheen;
  col += alb * rim * 0.6 * ao;
  return col;
}

void main() {
  vec3 N = normalize(vNormal);
  bool back = (uTwoSided == 1) && !gl_FrontFacing;
  vec3 T = normalize(vTangent - N * dot(N, vTangent));
  if (back) { N = -N; T = -T; }
  vec2 uv = back ? vec2(1.0 - vUv.x, vUv.y) : vUv;
  vec3 V = normalize(uCamPos - vWorld);
  gFw = max(length(fwidth(vWorld)), 1e-6);
  gSh = shadowAt(N);
  vec3 col;
  // 封面料只算一次（封面外侧 / 内侧包边 / 板侧边三处共用；分开算的话编译器要内联三份，编得很慢）
  MatS m = MatS(vec3(0.0), 0.0, 0.0, 1.0, 0.0);
  vec2 pc = uv * uSize;
  if (uSurf >= 1 && uSurf <= 3) m = coverMat(pc, uSurf == 3 ? vec2(0.5) : uv);

  if (uSurf == 0) {
    // 桌面：uv 就是世界坐标 xy
    vec2 p = vUv;
    DeskS d = deskMat(p);
    vec3 Nd = bumpN(N, d.h);
    float ao = 1.0 - 0.6 * exp(-max(sdBox(p, uFoot), 0.0) * 24.0);
    if (uFoot2.z > uFoot2.x) ao = min(ao, 1.0 - 0.6 * exp(-max(sdBox(p, uFoot2), 0.0) * 24.0));
    col = lightIt(d.alb, Nd, d.spec, d.shin, vec3(1.0), d.sheen, ao);
  } else if (uSurf == 1) {
    // 封面外侧：材质 +（书名签）+ 字（烫金 / 烫银 / 压印 / 印刷）
    vec2 p = pc;
    float inL = 0.0;
#if MAT == 4
    // 书名签（只有大理石纹纸有）：一块深色细纹皮贴在封面上，比封面高一点
    if (uLabel.z > uLabel.x) {
      vec2 fw = fwidth(uv) * 0.75;
      vec2 a0 = smoothstep(uLabel.xy - fw, uLabel.xy + fw, uv);
      vec2 a1 = 1.0 - smoothstep(uLabel.zw - fw, uLabel.zw + fw, uv);
      inL = a0.x * a0.y * a1.x * a1.y;
      float lk = aaK(170.0);
      float lp = vnoise(p * 170.0);
      vec3 la = toLinear(uLabelColor) * (0.9 + 0.14 * mix(0.5, lp, lk)) * (0.92 + 0.12 * fbm(p * 3.0));
      m.alb = mix(m.alb, la, inL);
      m.h = mix(m.h, lp * lk * 0.6, inL);
      m.spec = mix(m.spec, 0.16, inL);
      m.shin = mix(m.shin, 30.0, inL);
      m.sheen = mix(m.sheen, 0.05, inL);
    }
#endif
    float a = clamp(texture(uTex, uv).a, 0.0, 1.0);
    // 压痕的斜边用糊一点的字图（mip 往上取两级）：字边原本只有一两个像素宽的过渡，
    // 按它算法线斜边细得看不见；糊开以后字周围有一圈柔和的压痕高光 / 阴影，压印（无色）也认得出字
    float aSoft = clamp(texture(uTex, uv, 2.0).a, 0.0, 1.0);
    // 烫印把材质纹路压平、往下压一点：字里不带皮纹，字边自然出一道压痕斜边
    float amp = MAT == 0 || MAT == 5 ? 0.0005 : (MAT == 1 || MAT == 2 ? 0.0003 : 0.00018);
    float hW = m.h * amp * (1.0 - a * 0.9) + inL * 0.00045 - mix(a, aSoft, 0.7) * (uFoilMode == 2 ? 0.0009 : 0.00034);
    vec3 Nb = bumpN(N, hW);
    vec3 c0 = lightIt(m.alb, Nb, m.spec, m.shin, vec3(1.0), m.sheen, 1.0);
    vec3 stamp = texture(uTex, uv).rgb;
    bool customStamp = uTintedInk && min(stamp.r,min(stamp.g,stamp.b)) < 0.998;
    vec3 foil = toLinear(customStamp ? stamp : uFoil);
    vec3 cf;
    if (uFoilMode <= 1) {
      vec3 R = reflect(-V, Nb);
      float soft = smoothstep(0.55, 0.985, dot(R, normalize(uLightPos - vWorld)));
      float sky = 0.22 + 0.5 * clamp(R.z, 0.0, 1.0);
      float grain = 0.93 + 0.14 * vnoise(p * 650.0) * aaK(650.0);
      cf = foil * (sky + soft * 1.5) * mix(0.55, 1.0, gSh) * 0.9 * grain + lightIt(vec3(0.0), Nb, 1.3, 160.0, foil, 0.0, 1.0);
    } else if (uFoilMode == 2) {
      cf = lightIt(m.alb * 0.7, Nb, m.spec * 1.6 + 0.08, m.shin * 1.6, vec3(1.0), 0.0, 1.0);
    } else {
      cf = lightIt(foil * (0.94 + 0.06 * vnoise(p * 600.0) * aaK(600.0)), Nb, 0.05, 10.0, vec3(1.0), 0.0, 1.0);
    }
    col = mix(c0, cf, a);
  } else if (uSurf == 2) {
    // 封面内侧：四边是包过来的封面料（包边），中间贴衬纸；书脊那边是装订口，暗
    vec2 p = uv * uSize;
    float dFore = (uSpineU > 0.5 ? uv.x : 1.0 - uv.x) * uSize.x;
    float dSpine = (uSpineU > 0.5 ? 1.0 - uv.x : uv.x) * uSize.x;
    float d = min(dFore, min(uv.y, 1.0 - uv.y) * uSize.y);
    float turn = 1.0 - smoothstep(0.021 - gFw, 0.021 + gFw, d);
#if MAT == 4
    // 水拓纸的书：衬纸也是同一种花纸，包边和衬纸几乎连成一片
    vec3 endp = m.alb * 0.96;
    float endSpec = m.spec * 0.5;
#else
    vec3 endp = mix(toLinear(uPaper) * 0.9, toLinear(uBase), 0.12) * (0.95 + 0.07 * fbm(p * 30.0));
    float endSpec = 0.04;
#endif
    vec3 alb = mix(endp, m.alb * 0.92, turn);
    vec3 Nb = bumpN(N, turn * (0.00012 + m.h * 0.0003));
    float ao = 1.0 - 0.5 * exp(-dSpine * 70.0);
    col = lightIt(alb, Nb, mix(endSpec, m.spec * 0.7, turn), mix(10.0, m.shin, turn), vec3(1.0), 0.0, ao);
  } else if (uSurf == 3) {
    // 封面板侧边：包边的同一种料，暗一点
    col = lightIt(m.alb * 0.72, N, m.spec * 0.6, m.shin, vec3(1.0), 0.0, 1.0);
  } else if (uSurf == 4) {
    // 书页：纸纹 + 油墨字 +（目标页）视频
    vec2 p = uv * uSize;
    vec3 paper = toLinear(uPaper);
    float fib = mix(0.5, fbm(p * 45.0), aaK(45.0));
    vec3 alb = paper * (0.965 + 0.05 * fib);
    if (uAged == 1) {
      float edge = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
      alb = mix(alb * vec3(0.93, 0.86, 0.72), alb, smoothstep(0.0, 0.12, edge));
      // 霉斑（foxing）：零星几块不规则的褐色斑
      float fox = smoothstep(0.8, 0.9, vnoise(p * 13.0 + 3.7)) * (0.6 + 0.4 * vnoise(p * 60.0));
      alb = mix(alb, alb * vec3(0.78, 0.62, 0.42), fox * 0.5);
    }
    float ao = 1.0;
    vec3 Np = N;
    if (uGutter != 0) {
      float g = max(uGutter == 1 ? uv.x : 1.0 - uv.x, 0.0);
      ao = 1.0 - 0.36 * exp(-g * 22.0) - 0.08 * exp(-g * 5.0);
      vec3 toward = uGutter == 1 ? -T : T;
      Np = normalize(N + toward * 0.9 * exp(-g * 9.0));
    }
    Np = bumpN(Np, (fib * 0.3 + vnoise(p * 420.0) * 0.12 * aaK(420.0)) * 0.00008);
    vec4 inkF = texture(uTex, uv);
    vec4 inkB = texture(uTexBack, uv);
    vec4 mark = back ? inkB : inkF;
    float ink = mark.a;
    vec3 inkColor = uTintedInk && max(mark.r,max(mark.g,mark.b)) > 0.002 ? mark.rgb : uInk;
    alb = mix(alb, toLinear(inkColor) * (0.95 + 0.1 * vnoise(p * 800.0) * aaK(800.0)), ink * 0.93);
    vec3 lit = lightIt(alb, Np, 0.035, 9.0, vec3(1.0), 0.0, ao);
    // 视频：按透明度盖在纸上（片段被缩小 / 抠像 / 遮罩时，空出来的地方露纸）；框边按像素宽度抗锯齿
    vec2 lo = uVideoRect.xy;
    vec2 hi = uVideoRect.zw;
    vec2 local = uv - lo;
    if(uVideoPose.x != 0.0) {
      float s = sin(uVideoPose.x), c = cos(uVideoPose.x);
      vec2 center = (hi-lo)*0.5;
      local = (mat2(c,-s,s,c)*((local-center)*uSize))/uSize+center;
    }
    vec2 l = local / (hi - lo);
    vec4 tv = texture(uVideo, uVideoUv.xy + clamp(l, 0.0, 1.0) * uVideoUv.zw, -0.7);
    vec2 fl = max(fwidth(l), vec2(1e-5));
    vec2 e0 = clamp(l / fl + 0.5, 0.0, 1.0) * clamp((1.0 - l) / fl + 0.5, 0.0, 1.0);
    float cov = e0.x * e0.y * tv.a * uVideoPose.y * float(uHasVideo) * (back ? 0.0 : 1.0);
    vec3 vid = toLinear(tv.rgb);
    vec3 litVid = lightIt(vid * (0.965 + 0.05 * fib), Np, 0.02, 9.0, vec3(1.0), 0.0, ao);
    col = mix(lit, mix(litVid, vid, uClarity), cov);
  } else {
    // 书口（书页块的侧面）：一层层纸的细线；朝书脊那一面是装订口，压暗
    // 装订口那一面翻开时几乎是侧着看的（一两个像素宽），带细线会闪成一串虚线：只留压暗的纯色
    float spineSide = 1.0 - smoothstep(-0.9, -0.4, N.x);
    float t = vWorld.z * 2600.0 + vnoise(vec2(vWorld.x + vWorld.y, vWorld.z) * 40.0) * 4.0;
    float lines = mix(0.5, 0.5 + 0.5 * sin(t), aaK(414.0) * (1.0 - spineSide));
    vec3 alb = toLinear(uPaper) * (0.74 + 0.16 * lines) * (0.95 + 0.06 * vnoise(vWorld.xy * 300.0));
    col = lightIt(alb, N, 0.03, 8.0, vec3(1.0), 0.0, 1.0 - 0.75 * spineSide);
  }
  if (uPart.r>=0.0) col = toLinear(uPart.rgb)*clamp(0.45+dot(col,vec3(0.21,0.72,0.07)),0.15,1.6);
  outColor = vec4(pow(max(col, vec3(0.0)), vec3(1.0 / 2.2)), uPart.a);
}`

function fragSource(mat: number, desk: number): string {
  return `#version 300 es
#define MAT ${mat}
#define DESK ${desk}
precision highp float;
precision highp sampler2DShadow;
${FRAG_BODY}`
}

// ── GL 宿主（单例） ───────────────────────────────────────────────────

const UNIFORMS = [
  'uModel', 'uNormalMat', 'uViewProj', 'uLightVP', 'uSurf', 'uBase', 'uBase2', 'uSpec', 'uShin',
  'uDeskA', 'uDeskB', 'uFoil', 'uFoilMode', 'uPaper', 'uInk', 'uAged', 'uTex', 'uTexBack',
  'uTwoSided', 'uVideo', 'uHasVideo', 'uVideoRect', 'uVideoUv', 'uClarity', 'uSize', 'uGutter', 'uSpineU',
  'uLabel', 'uLabelColor', 'uLightDir', 'uLightPos', 'uLightColor', 'uSky', 'uGround', 'uCamPos', 'uShadow', 'uShadowTexel',
  'uFoot', 'uFoot2', 'uNoise', 'uPart', 'uVideoPose', 'uTintedInk'
] as const
type UName = (typeof UNIFORMS)[number]

/**
 * 一个着色器变体。u = null：已经交给 GPU 进程在编、还没取过结果（预热过的变体第一次用时基本不用等）。
 */
type Program = {
  prog: WebGLProgram
  vs: WebGLShader
  fs: WebGLShader
  u: Record<UName, WebGLUniformLocation | null> | null
  failed: boolean
  t0: number
}

type Host = {
  gl: GL
  canvas: HTMLCanvasElement
  /** 按「材质 × 桌面」编好的变体 */
  programs: Map<string, Program | null>
  depthProg: WebGLProgram
  du: { uModel: WebGLUniformLocation | null; uLightVP: WebGLUniformLocation | null }
  shadowTex: WebGLTexture
  shadowFbo: WebGLFramebuffer
  shadowSize: number
  videoTex: WebGLTexture
  dummyTex: WebGLTexture
  /** 256×256 固定种子的随机数贴图（着色器里的值噪声 / 哈希都从它取） */
  noiseTex: WebGLTexture
  sheet: Mesh
  sheetVerts: Float32Array
  aniso: number
  anisoExt: EXT_texture_filter_anisotropic | null
  lost: boolean
  /** 当前版面（比例）下的静态网格 */
  layoutKey: string
  meshes: Record<string, Mesh> | null
  /** 当前文字贴图 */
  artKey: string
  art: Record<string, { tex: WebGLTexture; w: number; h: number } | null>
  label: [number, number, number, number] | null
}

let host: Host | null = null
/** 建上下文失败（这台机器没有可用的 WebGL2）之后不再每帧重试 */
let unavailable = false
let retryAfter = 0

function compile(gl: GL, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type)
  if (!sh) return null
  gl.shaderSource(sh, src)
  gl.compileShader(sh)
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    previewLog.error('book', `书本开场着色器编译失败：${gl.getShaderInfoLog(sh) ?? ''}`)
    gl.deleteShader(sh)
    return null
  }
  return sh
}

function link(gl: GL, vs: string, fs: string): WebGLProgram | null {
  const v = compile(gl, gl.VERTEX_SHADER, vs)
  const f = compile(gl, gl.FRAGMENT_SHADER, fs)
  if (!v || !f) return null
  const p = gl.createProgram()
  if (!p) return null
  gl.attachShader(p, v)
  gl.attachShader(p, f)
  gl.linkProgram(p)
  gl.deleteShader(v)
  gl.deleteShader(f)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    previewLog.error('book', `书本开场着色器链接失败：${gl.getProgramInfoLog(p) ?? ''}`)
    return null
  }
  return p
}

const now = (): number => (typeof performance !== 'undefined' ? performance.now() : 0)

/** 开始编一个变体，不查状态（查状态会卡住主线程等 GPU 进程编完） */
function startProgram(h: Host, mat: number, desk: number): Program | null {
  const key = `${mat}:${desk}`
  const have = h.programs.get(key)
  if (have !== undefined) return have
  const gl = h.gl
  const vs = gl.createShader(gl.VERTEX_SHADER)
  const fs = gl.createShader(gl.FRAGMENT_SHADER)
  const prog = gl.createProgram()
  if (!vs || !fs || !prog) {
    h.programs.set(key, null)
    return null
  }
  gl.shaderSource(vs, VERT)
  gl.compileShader(vs)
  gl.shaderSource(fs, fragSource(mat, desk))
  gl.compileShader(fs)
  gl.attachShader(prog, vs)
  gl.attachShader(prog, fs)
  gl.linkProgram(prog)
  const made: Program = { prog, vs, fs, u: null, failed: false, t0: now() }
  h.programs.set(key, made)
  return made
}

/** 取一个能用的变体：没编过就现编（等它编完），预热过的直接取结果 */
function programFor(h: Host, mat: number, desk: number): Program | null {
  const made = startProgram(h, mat, desk)
  if (!made || made.failed) return null
  if (made.u) return made
  const gl = h.gl
  const key = `${mat}:${desk}`
  const ok = Boolean(gl.getProgramParameter(made.prog, gl.LINK_STATUS))
  if (!ok) {
    made.failed = true
    const log = gl.getShaderInfoLog(made.fs) || gl.getShaderInfoLog(made.vs) || gl.getProgramInfoLog(made.prog) || ''
    previewLog.error('book', `书本开场着色器变体 ${key} 编译失败：${log}`)
    return null
  }
  gl.detachShader(made.prog, made.vs)
  gl.detachShader(made.prog, made.fs)
  gl.deleteShader(made.vs)
  gl.deleteShader(made.fs)
  const u = {} as Record<UName, WebGLUniformLocation | null>
  for (const name of UNIFORMS) u[name] = gl.getUniformLocation(made.prog, name)
  made.u = u
  previewLog.log('book', 'info', `书本开场着色器变体 ${key} 就绪（从开始编到可用 ${Math.round(now() - made.t0)}ms）`)
  return made
}

/** 取图自检：GL 画的东西 drawImage 回 Canvas2D 拿不拿得到（拿不到 = 黑屏，宁可走兜底） */
function readBackOk(gl: GL, canvas: HTMLCanvasElement): boolean {
  try {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.clearColor(0, 0.5, 1, 1)
    gl.clear(gl.COLOR_BUFFER_BIT)
    const probe = document.createElement('canvas')
    probe.width = 1
    probe.height = 1
    const ctx = probe.getContext('2d', { willReadFrequently: true })
    if (!ctx) return false
    ctx.drawImage(canvas, 0, 0, 1, 1)
    const px = ctx.getImageData(0, 0, 1, 1).data
    return px[3] > 250 && Math.abs(px[1] - 128) < 14 && px[2] > 240 && px[0] < 14
  } catch {
    return false
  }
}

function makeTexture(gl: GL): WebGLTexture | null {
  const tex = gl.createTexture()
  if (!tex) return null
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  return tex
}

/** 固定种子（mulberry32）的 256×256 RGBA 随机数贴图：REPEAT + 线性过滤，着色器按格子取 */
function makeNoiseTexture(gl: GL): WebGLTexture | null {
  const tex = gl.createTexture()
  if (!tex) return null
  const n = 256
  const data = new Uint8Array(n * n * 4)
  let s = 0x2f6b9a1d
  for (let i = 0; i < data.length; i += 1) {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    data[i] = ((t ^ (t >>> 14)) >>> 0) & 255
  }
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, data)
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  return tex
}

function createHost(width: number, height: number): Host | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(2, width)
  canvas.height = Math.max(2, height)
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: true,
    depth: true,
    stencil: false,
    preserveDrawingBuffer: false,
    premultipliedAlpha: false,
    powerPreference: 'high-performance'
  })
  if (!gl) {
    previewLog.log('book', 'warn', '这台机器拿不到 WebGL2，书本开场改用平面兜底画法（没有立体翻页和光影）')
    return null
  }
  const lose = (): void => gl.getExtension('WEBGL_lose_context')?.loseContext()
  if (!readBackOk(gl, canvas)) {
    previewLog.log('book', 'error', '书本开场：WebGL 结果取不回 Canvas2D，改用平面兜底画法')
    lose()
    return null
  }
  const depthProg = link(gl, DEPTH_VERT, DEPTH_FRAG)
  if (!depthProg) {
    lose()
    return null
  }
  const du = { uModel: gl.getUniformLocation(depthProg, 'uModel'), uLightVP: gl.getUniformLocation(depthProg, 'uLightVP') }
  // 阴影贴图：深度纹理 + 硬件比较（sampler2DShadow 自带 2×2 双线性 PCF）
  const shadowSize = 2048
  const shadowTex = gl.createTexture()
  const shadowFbo = gl.createFramebuffer()
  const videoTex = makeTexture(gl)
  const dummyTex = makeTexture(gl)
  if (!shadowTex || !shadowFbo || !videoTex || !dummyTex) {
    lose()
    return null
  }
  gl.bindTexture(gl.TEXTURE_2D, shadowTex)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, shadowSize, shadowSize, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL)
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFbo)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowTex, 0)
  gl.drawBuffers([gl.NONE])
  gl.readBuffer(gl.NONE)
  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  if (status !== gl.FRAMEBUFFER_COMPLETE) {
    previewLog.log('book', 'error', `书本开场：阴影帧缓冲不完整（${status}），改用平面兜底画法`)
    lose()
    return null
  }
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
  // 没有字图的面绑这张 1×1 全透明图（着色器里一律取样，alpha = 0 就是没有字）
  gl.bindTexture(gl.TEXTURE_2D, dummyTex)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]))
  const noiseTex = makeNoiseTexture(gl)
  if (!noiseTex) {
    lose()
    return null
  }
  const row = SHEET_NV + 1
  const sheetVerts = new Float32Array((SHEET_NU + 1) * row * STRIDE)
  const sheet = uploadMesh(gl, sheetVerts, sheetIndices(), true)
  if (!sheet) {
    lose()
    return null
  }
  const anisoExt = gl.getExtension('EXT_texture_filter_anisotropic')
  const aniso = anisoExt ? Math.min(16, gl.getParameter(anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number) : 0
  const made: Host = {
    gl,
    canvas,
    programs: new Map(),
    depthProg,
    du,
    shadowTex,
    shadowFbo,
    shadowSize,
    videoTex,
    dummyTex,
    noiseTex,
    sheet,
    sheetVerts,
    aniso,
    anisoExt,
    lost: false,
    layoutKey: '',
    meshes: null,
    artKey: '',
    art: {},
    label: null
  }
  canvas.addEventListener('webglcontextlost', (event) => {
    // Intentional teardown also dispatches a loss event, often after the next host was created.
    if (host !== made) return
    event.preventDefault()
    made.lost = true
    previewLog.log('book', 'error', '书本开场：WebGL 上下文丢失，暂时用平面兜底画法')
  })
  previewLog.log('book', 'info', '书本开场 WebGL2 就绪')
  return made
}

function getHost(width: number, height: number): Host | null {
  if (host?.lost) host = null
  if (!host) {
    const now = typeof performance !== 'undefined' ? performance.now() : 0
    if (unavailable && now < retryAfter) return null
    host = createHost(width, height)
    if (!host) {
      unavailable = true
      // 失败之后隔 20 秒再试一次（GPU 进程重启、驱动恢复之后能自己回来）
      retryAfter = now + 20000
      return null
    }
    unavailable = false
  }
  if (host.canvas.width !== width || host.canvas.height !== height) {
    host.canvas.width = width
    host.canvas.height = height
  }
  return host
}

// ── 静态网格 / 贴图 ───────────────────────────────────────────────────

function buildMeshes(gl: GL, L: BookLayout): Record<string, Mesh> | null {
  const bw = L.boardW
  const bh = L.boardH
  const t = L.boardT
  const zt = L.boardT + L.block
  const px0 = L.gutter
  const px1 = L.gutter + L.pageW
  const X: V3 = [1, 0, 0]
  const Y: V3 = [0, 1, 0]
  const Z: V3 = [0, 0, 1]
  const nX: V3 = [-1, 0, 0]
  const nY: V3 = [0, -1, 0]
  const nZ: V3 = [0, 0, -1]
  const list: Record<string, MeshBuilder> = {
    desk: new MeshBuilder(),
    backTop: new MeshBuilder().face([bw / 2, 0, t], Z, Y, bw / 2, bh / 2),
    backEdges: new MeshBuilder()
      .face([bw, 0, t / 2], X, Z, bh / 2, t / 2)
      .face([bw / 2, bh / 2, t / 2], Y, Z, bw / 2, t / 2)
      .face([bw / 2, -bh / 2, t / 2], nY, Z, bw / 2, t / 2)
      .face([0, 0, t / 2], nX, Z, bh / 2, t / 2),
    blockTop: new MeshBuilder().face([(px0 + px1) / 2, 0, zt], Z, Y, L.pageW / 2, L.pageH / 2),
    blockEdges: new MeshBuilder()
      .face([px1, 0, (t + zt) / 2], X, Z, L.pageH / 2, L.block / 2)
      .face([(px0 + px1) / 2, L.pageH / 2, (t + zt) / 2], Y, Z, L.pageW / 2, L.block / 2)
      .face([(px0 + px1) / 2, -L.pageH / 2, (t + zt) / 2], nY, Z, L.pageW / 2, L.block / 2)
      .face([px0, 0, (t + zt) / 2], nX, Z, L.pageH / 2, L.block / 2),
    // 封面（局部坐标：书脊在原点，外侧在 z = t）
    frontOuter: new MeshBuilder().face([bw / 2, 0, t], Z, Y, bw / 2, bh / 2),
    frontInner: new MeshBuilder().face([bw / 2, 0, 0], nZ, Y, bw / 2, bh / 2),
    frontEdges: new MeshBuilder()
      .face([bw, 0, t / 2], X, Z, bh / 2, t / 2)
      .face([bw / 2, bh / 2, t / 2], Y, Z, bw / 2, t / 2)
      .face([bw / 2, -bh / 2, t / 2], nY, Z, bw / 2, t / 2)
      .face([0, 0, t / 2], nX, Z, bh / 2, t / 2)
  }
  // 桌面：uv 直接用世界坐标 xy（纹理按真实尺寸铺，不随画面拉伸）
  const desk = list.desk
  const D = 8
  for (const [x, y] of [
    [-D, D],
    [D, D],
    [D, -D],
    [-D, -D]
  ]) {
    desk.v.push(x, y, 0, 0, 0, 1, x, y, 1, 0, 0)
  }
  desk.i.push(0, 3, 2, 0, 2, 1)
  const out: Record<string, Mesh> = {}
  for (const [key, mb] of Object.entries(list)) {
    const mesh = buildMesh(gl, mb)
    if (!mesh) return null
    out[key] = mesh
  }
  return out
}

function freeMeshes(gl: GL, meshes: Record<string, Mesh> | null): void {
  if (!meshes) return
  for (const m of Object.values(meshes)) {
    gl.deleteVertexArray(m.vao)
    gl.deleteBuffer(m.vbo)
    gl.deleteBuffer(m.ibo)
  }
}

function uploadArt(h: Host, canvas: HTMLCanvasElement | null): { tex: WebGLTexture; w: number; h: number } | null {
  if (!canvas) return null
  const gl = h.gl
  const tex = gl.createTexture()
  if (!tex) return null
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas)
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  if (h.anisoExt && h.aniso > 1) gl.texParameterf(gl.TEXTURE_2D, h.anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, h.aniso)
  return { tex, w: canvas.width, h: canvas.height }
}

function ensureArt(h: Host, values: MotionValues, L: BookLayout, flips: number, frameAspect: number): void {
  const key = bookArtKey(values, L, flips, frameAspect)
  if (key === h.artKey) return
  const gl = h.gl
  for (const item of Object.values(h.art)) if (item) gl.deleteTexture(item.tex)
  const art: BookArt = buildBookArt(values, L, flips, frameAspect)
  const next: Host['art'] = {
    cover: uploadArt(h, art.cover),
    target: uploadArt(h, art.target)
  }
  art.front.forEach((c, k) => {
    next[`front${k}`] = uploadArt(h, c)
  })
  // 最后一页的背面就是左页（同一张图）：只传一次（重复 deleteTexture 同一个对象是空操作）
  const left = uploadArt(h, art.left)
  art.back.forEach((c, k) => {
    next[`back${k}`] = c && c === art.left ? left : uploadArt(h, c)
  })
  h.art = next
  h.label = art.label
  h.artKey = key
}

// ── 每帧 ──────────────────────────────────────────────────────────────

const MAT_KIND: Record<string, number> = { leather: 0, cloth: 1, linen: 2, kraft: 3, marble: 4, vintage: 5, hardcover: 6 }
const DESK_KIND: Record<string, number> = { oak: 0, walnut: 1, linen: 2, marble: 3, dark: 4 }
const LIGHT_DIR: V3 = norm([-0.42, 0.38, 0.82])

/**
 * 画一帧。成功返回这一帧的场景（调用方用来做暗角 / 记日志），失败返回 null（走兜底）。
 * work 里此刻是片段这一帧（在 box 里）：先整张上传当视频纹理，再把书画回去（整张覆盖）。
 */
export function renderBookGl(
  work: HTMLCanvasElement,
  workCtx: CanvasRenderingContext2D,
  box: { x: number; y: number; w: number; h: number },
  values: MotionValues,
  L: BookLayout,
  tl: BookTimeline,
  t: number
): BookScene | null {
  const W = work.width
  const H = work.height
  const h = getHost(W, H)
  if (!h) return null
  const gl = h.gl
  if (gl.isContextLost()) {
    h.lost = true
    return null
  }
  try {
    const mat = bookMaterialOf(values)
    const desk = deskOf(values)
    const program = programFor(h, MAT_KIND[mat.kind] ?? 0, DESK_KIND[desk.id] ?? 0)
    if (!program?.u) return null
    const u = program.u
    const layoutKey = `${L.aspect.toFixed(4)}`
    if (h.layoutKey !== layoutKey || !h.meshes) {
      freeMeshes(gl, h.meshes)
      h.meshes = buildMeshes(gl, L)
      h.layoutKey = layoutKey
      if (!h.meshes) return null
    }
    const meshes = h.meshes
    const flips = tl.flips.length
    ensureArt(h, values, L, flips, W / H)

    // 视频纹理：work 整张（片段画面在 box 里），着色器只取 box 那一块
    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D, h.videoTex)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, work)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    if (h.anisoExt && h.aniso > 1) gl.texParameterf(gl.TEXTURE_2D, h.anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, h.aniso))

    const frame: FrameFit = { fw: box.w / W, fh: box.h / H, aspect: W / H }
    const parts = new EffectMembers(values)
    const clocks = bookTimes(parts,t,tl)
    const snapshot = (at:number) => bookSceneAt(L,values,tl,at,frame)
    const scene = snapshot(clocks.cameraAt)
    const cam = scene.camera
    editBookCamera(cam,clocks.camera)
    if(clocks.coverAt!==clocks.cameraAt)scene.cover=snapshot(clocks.coverAt).cover
    scene.sheets=scene.sheets.map((sheet,i)=>{
      const edit=clocks.leaves[i]
      return edit.time===clocks.cameraAt ? sheet : snapshot(edit.time).sheets[i]
    })
    const eye: V3 = [cam.target[0], cam.target[1] - cam.dist * Math.sin(cam.pitch), cam.target[2] + cam.dist * Math.cos(cam.pitch)]
    if(clocks.camera.turn){
      const turn=clocks.camera.turn*Math.PI/180, dz=eye[2]-cam.target[2]
      eye[0]+=dz*Math.sin(turn)
      eye[2]=cam.target[2]+dz*Math.cos(turn)
    }
    const up: V3 = [Math.sin(cam.roll), Math.cos(cam.roll), 0]
    const near = Math.max(0.01, cam.dist * 0.08)
    const proj = perspective(BOOK_FOV, W / H, near, cam.dist * 6 + 8)
    const view = lookAt(eye, cam.target, up)
    const viewProj = mul(proj, view)
    const light = parts.first('bk-light',t)
    const lightDir = light.x||light.y||light.z ? norm(add(LIGHT_DIR,[light.x??0,-(light.y??0),light.z??0])) : LIGHT_DIR
    const lightEye = scale(lightDir, 6)
    const lightVP = mul(ortho(-1.6, 1.6, -1.35, 1.35, 1, 12), lookAt(lightEye, [0, 0, 0], [0, 1, 0]))

    // 场景里的书：封面角度、每页
    const zR = L.boardT + L.block
    const zL = L.boardT
    const eps = 0.0011
    // 合上时封面压在最上面那张待翻页之上（不然翻开头几度时书页会从封面板里穿出来）
    const zClosed = zR + eps * (flips + 1)
    const coverHz = zClosed + (zL - zClosed) * smooth((scene.cover - Math.PI / 2) / (Math.PI / 2))
    const frontM = hingeMatrix(scene.cover, 0, coverHz)
    const visibleSheet = (k:number)=>clocks.leaves[k]?.alpha!==0
    let lastLanded=-1, lastVisible=-1
    scene.sheets.forEach((s,k)=>{
      if(!visibleSheet(k))return
      lastVisible=k
      if(s.p>=1 && s.rigid===undefined)lastLanded=k
    })
    type SheetDraw = { k: number; hz: number; angle: (s: number) => number; model: Mat4 }
    const sheetDraws: SheetDraw[] = []
    const S = L.gutter + L.pageW
    const curl = 1.1
    scene.sheets.forEach((s, k) => {
      if (!visibleSheet(k))return
      if (s.rigid !== undefined) {
        if (k !== lastVisible) return
        // 局部坐标里按「封面平躺在左边」摆（贴在衬纸上方 eps），再和封面同一根轴刚体转
        sheetDraws.push({ k, hz: eps * (k + 1), angle: () => Math.PI, model: hingeMatrix(s.rigid - Math.PI, 0, coverHz) })
        return
      }
      if (s.p >= 1) {
        if (k !== lastLanded) return
        sheetDraws.push({ k, hz: zL + eps * (k + 1), angle: () => Math.PI, model: IDENTITY })
        return
      }
      if (s.p <= 0) {
        // 还没翻的：只画最上面那张（下面的被它挡着）
        const firstWaiting = scene.sheets.findIndex((o,i) => visibleSheet(i) && o.p <= 0 && o.rigid === undefined)
        if (k !== firstWaiting) return
        sheetDraws.push({ k, hz: zR + eps * (flips - k), angle: () => 0, model: IDENTITY })
        return
      }
      const theta = Math.PI * s.p
      const bend = curl * Math.sin(Math.PI * s.p)
      const hz = zR + eps * (flips - k) + (zL + eps * (k + 1) - zR - eps * (flips - k)) * smooth((theta - Math.PI / 2) / (Math.PI / 2))
      sheetDraws.push({
        k,
        hz,
        angle: (sv: number) => Math.min(Math.PI, Math.max(0, theta + bend * (sv / S) ** 1.4)),
        model: IDENTITY
      })
    })

    const foil = strParam(values, 'foil', 'gold')
    const foilMode = foil === 'gold' ? 0 : foil === 'silver' ? 1 : foil === 'emboss' ? 2 : 3
    const paper = paperColorOf(values)

    // ① 阴影贴图
    gl.bindFramebuffer(gl.FRAMEBUFFER, h.shadowFbo)
    gl.viewport(0, 0, h.shadowSize, h.shadowSize)
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LEQUAL)
    gl.disable(gl.CULL_FACE)
    gl.disable(gl.BLEND)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    gl.enable(gl.POLYGON_OFFSET_FILL)
    gl.polygonOffset(2, 4)
    gl.useProgram(h.depthProg)
    gl.uniformMatrix4fv(h.du.uLightVP, false, lightVP)
    const pieceKey = (mesh:Mesh,k?:number):string => {
      if(mesh===h.sheet)return 'bk-leaf-'+k
      if(mesh===meshes.desk)return 'bk-desk'
      if(mesh===meshes.backTop||mesh===meshes.backEdges)return 'bk-back'
      if(mesh===meshes.blockTop)return 'bk-page'
      if(mesh===meshes.blockEdges)return 'bk-edges'
      return 'bk-front'
    }
    const depthDraw = (mesh: Mesh, model: Mat4, k?:number): void => {
      gl.bindVertexArray(mesh.vao)
      for(const edit of parts.at(pieceKey(mesh,k),t)){
        if(edit.alpha===0)continue
        gl.uniformMatrix4fv(h.du.uModel,false,partMatrix(model,edit))
        gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0)
      }
    }
    const drawSheetMesh = (d: SheetDraw): void => {
      sheetVertices(L, d.hz, d.angle, h.sheetVerts)
      gl.bindBuffer(gl.ARRAY_BUFFER, h.sheet.vbo)
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, h.sheetVerts)
    }
    depthDraw(meshes.backTop, IDENTITY)
    depthDraw(meshes.blockTop, IDENTITY)
    depthDraw(meshes.blockEdges, IDENTITY)
    depthDraw(meshes.frontOuter, frontM)
    depthDraw(meshes.frontInner, frontM)
    for (const d of sheetDraws) {
      drawSheetMesh(d)
      depthDraw(h.sheet, d.model, d.k)
    }
    gl.disable(gl.POLYGON_OFFSET_FILL)

    // ② 主画面
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, W, H)
    gl.clearColor(0, 0, 0, 1)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.useProgram(program.prog)
    gl.uniformMatrix4fv(u.uViewProj, false, viewProj)
    gl.uniformMatrix4fv(u.uLightVP, false, lightVP)
    gl.uniform3fv(u.uLightDir, lightDir)
    gl.uniform3fv(u.uLightPos, scale(lightDir, 3.4))
    gl.uniform3fv(u.uLightColor, scale(rgbOf(light.tint,[0.76,0.71,0.64]),(light.alpha??1)*(light.size??1)))
    gl.uniform3fv(u.uSky, [0.5, 0.51, 0.54])
    gl.uniform3fv(u.uGround, [0.27, 0.24, 0.21])
    gl.uniform3fv(u.uCamPos, eye)
    gl.uniform1f(u.uShadowTexel, 1 / h.shadowSize)
    gl.uniform3fv(u.uBase, mat.base)
    gl.uniform3fv(u.uBase2, mat.base2)
    gl.uniform1f(u.uSpec, mat.spec)
    gl.uniform1f(u.uShin, mat.shin)
    gl.uniform3fv(u.uDeskA, desk.a)
    gl.uniform3fv(u.uDeskB, desk.b)
    gl.uniform3fv(u.uFoil, foilColorOf(foil, mat))
    gl.uniform1i(u.uFoilMode, foilMode)
    gl.uniform3fv(u.uPaper, paper)
    gl.uniform3fv(u.uInk, INK)
    gl.uniform1i(u.uAged, strParam(values, 'paper', 'cream') === 'aged' ? 1 : 0)
    gl.uniform1f(u.uClarity, scene.clarity)
    const video = parts.first('bk-video',t)
    const dw=(L.rect.u1-L.rect.u0)*((video.size??1)-1)/2
    const dh=(L.rect.v1-L.rect.v0)*((video.size??1)-1)/2
    gl.uniform4f(u.uVideoRect,L.rect.u0+(video.x??0)-dw,L.rect.v0+(video.y??0)-dh,
      L.rect.u1+(video.x??0)+dw,L.rect.v1+(video.y??0)+dh)
    gl.uniform2f(u.uVideoPose,(video.angle??0)*Math.PI/180,video.alpha??1)
    gl.uniform1i(u.uTintedInk,parts.state?.items.some(e=>e.key.startsWith('bk-art-')&&e.tint)?1:0)
    gl.uniform4f(u.uVideoUv, box.x / W, box.y / H, box.w / W, box.h / H)
    const lb = h.label
    gl.uniform4f(u.uLabel, lb ? lb[0] : 0, lb ? lb[1] : 0, lb ? lb[2] : 0, lb ? lb[3] : 0)
    gl.uniform3fv(u.uLabelColor, mat.plate ?? mat.base2)
    // 书在桌上的落脚（接触阴影）：底板；封面翻开后再加左边那块
    gl.uniform4f(u.uFoot, 0, -L.boardH / 2, L.boardW, L.boardH / 2)
    if (scene.cover > Math.PI * 0.75) gl.uniform4f(u.uFoot2, -L.boardW, -L.boardH / 2, 0, L.boardH / 2)
    else gl.uniform4f(u.uFoot2, 0, 0, 0, 0)
    // 贴图单元：0 字图 / 1 背面字图 / 2 视频 / 3 阴影 / 4 随机数
    gl.uniform1i(u.uTex, 0)
    gl.uniform1i(u.uTexBack, 1)
    gl.uniform1i(u.uVideo, 2)
    gl.uniform1i(u.uShadow, 3)
    gl.uniform1i(u.uNoise, 4)
    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D, h.videoTex)
    gl.activeTexture(gl.TEXTURE3)
    gl.bindTexture(gl.TEXTURE_2D, h.shadowTex)
    gl.activeTexture(gl.TEXTURE4)
    gl.bindTexture(gl.TEXTURE_2D, h.noiseTex)

    const bindArt = (unit: number, item: { tex: WebGLTexture; w: number; h: number } | null | undefined): void => {
      gl.activeTexture(unit === 0 ? gl.TEXTURE0 : gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, item?.tex ?? h.dummyTex)
    }
    const draw = (
      mesh: Mesh,
      model: Mat4,
      surf: number,
      o: { size?: [number, number]; tex?: string; back?: string; video?: boolean; gutter?: number; twoSided?: boolean; spineU?: number } = {}
    ): void => {
      const instances=parts.at(pieceKey(mesh,mesh===h.sheet?Number(o.tex?.slice(5)):undefined),t)
      if(!instances.length)return
      gl.uniform1i(u.uSurf, surf)
      gl.uniform2fv(u.uSize, o.size ?? [1, 1])
      bindArt(0, o.tex ? h.art[o.tex] : null)
      bindArt(1, o.back ? h.art[o.back] : null)
      gl.uniform1i(u.uHasVideo, o.video ? 1 : 0)
      gl.uniform1i(u.uGutter, o.gutter ?? 0)
      gl.uniform1i(u.uTwoSided, o.twoSided ? 1 : 0)
      gl.uniform1f(u.uSpineU, o.spineU ?? 0)
      gl.bindVertexArray(mesh.vao)
      for(const edit of instances) {
        const alpha=Math.max(0,Math.min(1,edit.alpha??1))
        if(!alpha)continue
        const pose=partMatrix(model,edit)
        gl.uniformMatrix4fv(u.uModel,false,pose)
        gl.uniformMatrix3fv(u.uNormalMat,false,normalMat(pose))
        const tint=rgbOf(edit.tint,[-1,-1,-1])
        gl.uniform4f(u.uPart,tint[0],tint[1],tint[2],alpha)
        if(alpha<1) {
          gl.enable(gl.BLEND)
          gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
        }
        gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0)
        if(alpha<1)gl.disable(gl.BLEND)
      }
    }
    const coverSize: [number, number] = [L.boardW, L.boardH]
    const pageSize: [number, number] = [L.pageW, L.pageH]
    draw(meshes.desk, IDENTITY, 0)
    draw(meshes.backTop, IDENTITY, 2, { size: coverSize, spineU: 0 })
    draw(meshes.backEdges, IDENTITY, 3, { size: [L.boardW, L.boardT] })
    draw(meshes.blockTop, IDENTITY, 4, { size: pageSize, tex: 'target', video: true, gutter: 1 })
    draw(meshes.blockEdges, IDENTITY, 5, { size: pageSize })
    draw(meshes.frontOuter, frontM, 1, { size: coverSize, tex: 'cover' })
    draw(meshes.frontInner, frontM, 2, { size: coverSize, spineU: 1 })
    draw(meshes.frontEdges, frontM, 3, { size: [L.boardW, L.boardT] })
    for (const d of sheetDraws) {
      drawSheetMesh(d)
      const flat = scene.sheets[d.k]
      const landed = flat.p >= 1 || flat.rigid !== undefined
      draw(h.sheet, d.model, 4, {
        size: pageSize,
        tex: `front${d.k}`,
        back: `back${d.k}`,
        twoSided: true,
        gutter: landed ? 2 : flat.p <= 0 ? 1 : 0
      })
    }
    gl.bindVertexArray(null)

    // ③ 交回 Canvas2D（同一个任务里取，preserveDrawingBuffer:false 也取得到）
    workCtx.save()
    workCtx.setTransform(1, 0, 0, 1, 0, 0)
    workCtx.globalAlpha = 1
    workCtx.filter = 'none'
    workCtx.globalCompositeOperation = 'copy'
    workCtx.drawImage(h.canvas, 0, 0, W, H)
    workCtx.globalCompositeOperation = 'source-over'
    const vignette=parts.first('bk-vignette',t)
    const darkness=scene.vignette*(vignette.alpha??1)
    if (darkness > 0.001) {
      const v = workCtx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.32, W / 2, H / 2, Math.hypot(W, H) * 0.62)
      v.addColorStop(0, 'rgba(0,0,0,0)')
      const rgb=rgbOf(vignette.tint,[0,0,0]).map(c=>Math.round(c*255))
      v.addColorStop(1, `rgba(${rgb.join(',')},${0.32 * darkness})`)
      workCtx.fillStyle = v
      workCtx.fillRect(0, 0, W, H)
    }
    workCtx.restore()
    return scene
  } catch (error) {
    previewLog.error('book', '书本开场 WebGL 渲染出错，这一帧改用平面兜底画法', error)
    return null
  }
}

/**
 * 预热：建好上下文、把这组参数要用的着色器变体交给 GPU 进程去编，不等结果。
 * AI 工具刚把效果放上时间线就调它 —— 等到第一帧真的要画时，编译多半已经在后台做完了。
 * 返回 false = 这台机器拿不到 WebGL2（会走平面兜底）。
 */
export function prewarmBookGl(values: MotionValues, width: number, height: number): boolean {
  const h = getHost(Math.max(2, Math.round(width)), Math.max(2, Math.round(height)))
  if (!h) return false
  const mat = bookMaterialOf(values)
  const desk = deskOf(values)
  startProgram(h, MAT_KIND[mat.kind] ?? 0, DESK_KIND[desk.id] ?? 0)
  return true
}

/** Dispose even unfinished shader variants when the last project user leaves. */
export function disposeBookGl(): void {
  const h = host
  host = null
  if (!h) return
  const { gl } = h
  if (!gl.isContextLost()) {
    freeMeshes(gl, h.meshes)
    freeMeshes(gl, { sheet: h.sheet })
    for (const m of h.programs.values()) {
      if (!m) continue
      if (!m.u) {
        gl.deleteShader(m.vs)
        gl.deleteShader(m.fs)
      }
      gl.deleteProgram(m.prog)
    }
    gl.deleteProgram(h.depthProg)
    gl.deleteFramebuffer(h.shadowFbo)
    const textures = new Set([h.videoTex, h.shadowTex, h.noiseTex, h.dummyTex])
    for (const art of Object.values(h.art)) if (art) textures.add(art.tex)
    for (const texture of textures) gl.deleteTexture(texture)
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
  h.canvas.width = h.canvas.height = 0
}
