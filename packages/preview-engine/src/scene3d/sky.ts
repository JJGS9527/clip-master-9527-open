/**
 * 3D合成的天空、动态云层和雨雪（成片的渲染器和 3D 视口共用；每个渲染器一套 SkyRig）。
 *
 * - 天空：Preetham 大气散射（和 three.js 示例里的 Sky 同一套公式），按太阳方向、浑浊度、瑞利 / 米氏散射算颜色，
 *   地平线以下渐变到地面色，太阳落下去之后能叠星星。画法是一遍全屏着色（每个像素按视线方向算），所以不受远裁面限制。
 * - 环境光照：同一个天空（不带太阳圆盘）画进一个立方体，PMREM 预滤波成环境贴图，模型的漫反射 / 反射都从这里来；
 *   参数变了才重做（太阳高度打了关键帧时按 0.5° 一档重做）。
 * - 云：在云底到云顶之间（米）沿视线步进（ray march）一层 3D 噪声，每一步朝太阳再取几次算自阴影，
 *   Henyey-Greenstein 相位函数算逆光的亮边。半分辨率画进一张浮点贴图，天空那一遍再叠上去。
 *   风把云往一个方向吹走（位置按时间积分，见 evaluate.ts 的 cloudAt），「变化」让云自己慢慢变形。
 * - 雨雪：最后盖在画面上的一遍（不进景深）：几层按视线方向排的雨丝 / 雪花，近的大、快，远的小、慢。
 *
 * 颜色：天空、云按物理量（线性）算，最后和受光的模型同一套色调映射 + 曝光 + sRGB 编码（见 S3D_TONE_GLSL）；
 * 没有天空只有云时底是透明的（云按 alpha 盖在下面的素材上）。
 */
import * as THREE from 'three'
import { rgbOf, type AtmosphereDesc, type CloudDesc, type RenderSettings, type SceneDesc } from './evaluate'

// ── 色调映射（模型、天空、云共用） ──

/** 和渲染3D 的「色调映射」选项对应的编号 */
export function toneIndex(render: RenderSettings | undefined): number {
  const tone = render?.toneMapping ?? 'neutral'
  return tone === 'aces' ? 1 : tone === 'agx' ? 2 : tone === 'neutral' ? 3 : 0
}

export function exposureOf(render: RenderSettings | undefined): number {
  return 2 ** (render?.exposure ?? 0)
}

/**
 * 线性颜色 → 屏幕上的颜色：曝光、色调映射（ACES / AgX / Khronos 中性）、sRGB 编码。
 * 名字都带 s3d 前缀，注进 three 自带材质时不和它自己的函数撞名
 */
export const S3D_TONE_GLSL = /* glsl */ `
uniform float s3dExposure;
uniform int s3dTone;
vec3 s3dAces(vec3 color) {
  const mat3 inM = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
  const mat3 outM = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
  color = inM * (color / 0.6);
  vec3 a = color * (color + 0.0245786) - 0.000090537;
  vec3 b = color * (0.983729 * color + 0.4329510) + 0.238081;
  return clamp(outM * (a / b), 0.0, 1.0);
}
vec3 s3dAgxCurve(vec3 x) {
  vec3 x2 = x * x;
  vec3 x4 = x2 * x2;
  return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
}
vec3 s3dAgx(vec3 color) {
  const mat3 toRec2020 = mat3(vec3(0.6274, 0.0691, 0.0164), vec3(0.3293, 0.9195, 0.0880), vec3(0.0433, 0.0113, 0.8956));
  const mat3 fromRec2020 = mat3(vec3(1.6605, -0.1246, -0.0182), vec3(-0.5876, 1.1329, -0.1006), vec3(-0.0728, -0.0083, 1.1187));
  const mat3 inset = mat3(vec3(0.856627153315983, 0.137318972929847, 0.11189821299995), vec3(0.0951212405381588, 0.761241990602591, 0.0767994186031903), vec3(0.0482516061458583, 0.101439036467562, 0.811302368396859));
  const mat3 outset = mat3(vec3(1.1271005818144368, -0.1413297634984383, -0.14132976349843826), vec3(-0.11060664309660323, 1.157823702216272, -0.11060664309660294), vec3(-0.016493938717834573, -0.016493938717834257, 1.2519364065950405));
  color = inset * (toRec2020 * color);
  color = clamp((log2(max(color, 1e-10)) + 12.47393) / 16.499999, 0.0, 1.0);
  color = outset * s3dAgxCurve(color);
  color = pow(max(vec3(0.0), color), vec3(2.2));
  return clamp(fromRec2020 * color, 0.0, 1.0);
}
vec3 s3dNeutral(vec3 color) {
  const float start = 0.76;
  const float desat = 0.15;
  float x = min(color.r, min(color.g, color.b));
  float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
  color -= offset;
  float peak = max(color.r, max(color.g, color.b));
  if (peak < start) return color;
  float d = 1.0 - start;
  float newPeak = 1.0 - d * d / (peak + d - start);
  color *= newPeak / peak;
  float g = 1.0 - 1.0 / (desat * (peak - newPeak) + 1.0);
  return mix(color, vec3(newPeak), g);
}
vec3 s3dToneMap(vec3 c) {
  c = max(c * s3dExposure, 0.0);
  if (s3dTone == 1) return s3dAces(c);
  if (s3dTone == 2) return s3dAgx(c);
  if (s3dTone == 3) return clamp(s3dNeutral(c), 0.0, 1.0);
  return clamp(c, 0.0, 1.0);
}
vec3 s3dSrgb(vec3 c) {
  return mix(pow(c, vec3(0.41666)) * 1.055 - vec3(0.055), c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308))));
}
vec3 s3dDisplay(vec3 linear) { return s3dSrgb(s3dToneMap(linear)); }`

export type ToneUniforms = { s3dExposure: THREE.IUniform<number>; s3dTone: THREE.IUniform<number> }

export function makeToneUniforms(): ToneUniforms {
  return { s3dExposure: { value: 1 }, s3dTone: { value: 3 } }
}

export function setToneUniforms(uniforms: ToneUniforms, render: RenderSettings | undefined): void {
  uniforms.s3dExposure.value = exposureOf(render)
  uniforms.s3dTone.value = toneIndex(render)
}

/** sRGB 的 #hex → 线性的 THREE.Color（色彩管理关着，换算自己做） */
export function linearColor(hex: string, target = new THREE.Color()): THREE.Color {
  const [r, g, b] = rgbOf(hex, [1, 1, 1])
  const lin = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  return target.setRGB(lin(r), lin(g), lin(b))
}

// ── 天空 ──

const SKY_GLSL = /* glsl */ `
uniform vec3 uSunDir;
uniform float uSunE;
uniform float uSunfade;
uniform vec3 uBetaR;
uniform vec3 uBetaM;
uniform float uMieG;
uniform float uSkyBright;
uniform vec3 uGround;
uniform float uDiskCos;
uniform float uStars;
const float SKY_PI = 3.141592653589793;
float skyRayleighPhase(float c) { return 0.05968310365946075 * (1.0 + c * c); }
float skyHgPhase(float c, float g) {
  float g2 = g * g;
  return 0.07957747154594767 * (1.0 - g2) / pow(1.0 - 2.0 * g * c + g2, 1.5);
}
vec3 skyAbove(vec3 direction, bool disk) {
  vec3 up = vec3(0.0, 1.0, 0.0);
  float zenith = acos(max(0.0, dot(up, direction)));
  float inv = 1.0 / (cos(zenith) + 0.15 * pow(93.885 - zenith * 180.0 / SKY_PI, -1.253));
  vec3 Fex = exp(-(uBetaR * 8.4e3 * inv + uBetaM * 1.25e3 * inv));
  float cosTheta = dot(direction, uSunDir);
  vec3 betaRTheta = uBetaR * skyRayleighPhase(cosTheta * 0.5 + 0.5);
  vec3 betaMTheta = uBetaM * skyHgPhase(cosTheta, uMieG);
  vec3 ratio = (betaRTheta + betaMTheta) / max(uBetaR + uBetaM, vec3(1e-12));
  vec3 Lin = pow(max(uSunE * ratio * (1.0 - Fex), 0.0), vec3(1.5));
  Lin *= mix(vec3(1.0), pow(max(uSunE * ratio * Fex, 0.0), vec3(0.5)), clamp(pow(1.0 - dot(up, uSunDir), 5.0), 0.0, 1.0));
  vec3 L0 = vec3(0.1) * Fex;
  if (disk && uDiskCos > -1.5) {
    float sundisk = smoothstep(uDiskCos, uDiskCos + 0.00002 + (1.0 - uDiskCos) * 0.08, cosTheta);
    L0 += uSunE * 19000.0 * Fex * sundisk;
  }
  vec3 tex = (Lin + L0) * 0.04 + vec3(0.0, 0.0003, 0.00075);
  return pow(max(tex, 0.0), vec3(1.0 / (1.2 + 1.2 * uSunfade))) * 0.5;
}
float skyHash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
vec3 skyRadiance(vec3 direction, bool disk) {
  vec3 col;
  if (direction.y >= 0.0) col = skyAbove(direction, disk);
  else {
    vec3 horizon = skyAbove(normalize(vec3(direction.x, 0.0005, direction.z)), false);
    float level = 0.04 + 0.5 * clamp(uSunDir.y * 2.5 + 0.1, 0.0, 1.0);
    col = mix(horizon, uGround * level, smoothstep(0.0, 0.08, -direction.y));
  }
  if (uStars > 0.0 && direction.y > 0.0) {
    float night = smoothstep(0.05, -0.18, uSunDir.y);
    vec3 p = direction * 420.0;
    vec3 cell = floor(p);
    float h = skyHash13(cell);
    if (h > 0.9965 && night > 0.0) {
      vec3 c = cell + 0.5 + (vec3(skyHash13(cell + 1.7), skyHash13(cell + 5.3), skyHash13(cell + 9.1)) - 0.5) * 0.6;
      float star = smoothstep(0.12, 0.0, length(p - c)) * (h - 0.9965) / 0.0035;
      col += vec3(star * uStars * 0.6 * night * smoothstep(0.0, 0.12, direction.y));
    }
  }
  return col * uSkyBright + vec3(0.0006, 0.0009, 0.002);
}`

/** 全屏那一遍：从相机矩阵反推每个像素的视线方向 */
const RAY_GLSL = /* glsl */ `
uniform mat4 uInvProj;
uniform mat4 uCamWorld;
varying vec2 vNdc;
vec3 viewRay() {
  vec4 v = uInvProj * vec4(vNdc, 1.0, 1.0);
  vec3 dir = normalize(v.xyz / max(abs(v.w), 1e-6) * sign(v.w));
  return normalize(mat3(uCamWorld) * dir);
}`

const QUAD_VERT = /* glsl */ `
varying vec2 vNdc;
void main() {
  vNdc = position.xy;
  gl_Position = vec4(position.xy, 1.0, 1.0);
}`

const SKY_FRAG = /* glsl */ `
${SKY_GLSL}
${RAY_GLSL}
${S3D_TONE_GLSL}
uniform sampler2D uClouds;
uniform float uHasClouds;
uniform float uHasSky;
uniform vec2 uRes;
uniform float uToonSky;
uniform vec3 uToonTop;
uniform vec3 uToonHorizon;
uniform vec3 uToonGround;
vec3 toonSkySrgb(vec3 c) {
  return mix(pow(c, vec3(0.41666)) * 1.055 - vec3(0.055), c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308))));
}
void main() {
  vec3 dir = viewRay();
  vec4 cloud = uHasClouds > 0.5 ? texture2D(uClouds, gl_FragCoord.xy / uRes) : vec4(0.0);
  if (uToonSky > 0.5) {
    // 卡通天空：地平线附近亮、往上渐变成天蓝；地平线以下一刀切成地色（和卡通材质一样不做色调映射）
    float up = clamp(dir.y, 0.0, 1.0);
    vec3 sky = mix(uToonHorizon, uToonTop, smoothstep(0.0, 0.55, pow(up, 0.8)));
    sky = mix(sky, uToonGround, step(dir.y, -0.002));
    gl_FragColor = vec4(toonSkySrgb(max(sky * (1.0 - cloud.a) + cloud.rgb, vec3(0.0))), 1.0);
  } else if (uHasSky > 0.5) {
    vec3 sky = skyRadiance(dir, true);
    gl_FragColor = vec4(s3dDisplay(sky * (1.0 - cloud.a) + cloud.rgb), 1.0);
  } else {
    float a = clamp(cloud.a, 0.0, 1.0);
    vec3 c = a > 1e-4 ? cloud.rgb / a : vec3(0.0);
    gl_FragColor = vec4(s3dDisplay(c) * a, a);
  }
}`

/** 环境光照用的天空（不带太阳圆盘：太阳由太阳光管；线性输出，PMREM 要的就是物理量） */
const ENV_VERT = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`

const ENV_FRAG = /* glsl */ `
${SKY_GLSL}
varying vec3 vWorld;
void main() {
  gl_FragColor = vec4(skyRadiance(normalize(vWorld - cameraPosition), false), 1.0);
}`

// ── 云 ──

const CLOUD_FRAG = /* glsl */ `
precision highp sampler3D;
uniform sampler3D uNoise;
${RAY_GLSL}
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunLight;
uniform vec3 uAmbient;
uniform int uCount;
uniform vec4 uA[3];
uniform vec4 uB[3];
uniform vec4 uC[3];
uniform vec4 uD[3];
uniform float uJitter;
float cloudHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float shapeAt(vec3 q) { return texture(uNoise, q).r * 0.6 + texture(uNoise, q * 2.03).r * 0.28 + texture(uNoise, q * 4.11).r * 0.12; }
float detailAt(vec3 q) { return texture(uNoise, q).g * 0.62 + texture(uNoise, q * 2.17).g * 0.38; }
float profileOf(float h, float type) {
  if (type < 0.5) return smoothstep(0.0, 0.12, h) * smoothstep(1.0, 0.45, h);
  if (type < 1.5) return smoothstep(0.0, 0.3, h) * smoothstep(1.0, 0.65, h);
  if (type < 2.5) return 1.0;
  return smoothstep(0.0, 0.07, h) * smoothstep(1.0, 0.8, h);
}
vec4 layerA(int i) { return i == 0 ? uA[0] : i == 1 ? uA[1] : uA[2]; }
vec4 layerB(int i) { return i == 0 ? uB[0] : i == 1 ? uB[1] : uB[2]; }
vec4 layerC(int i) { return i == 0 ? uC[0] : i == 1 ? uC[1] : uC[2]; }
vec4 layerD(int i) { return i == 0 ? uD[0] : i == 1 ? uD[1] : uD[2]; }
float densityAt(vec3 p, vec4 A, vec4 B, vec4 C, vec4 D, bool cheap) {
  float h = (p.y - A.x) / A.y;
  if (h < 0.0 || h > 1.0) return 0.0;
  float feature = 2200.0 * B.w * (C.z > 0.5 && C.z < 1.5 ? 2.2 : 1.0) * (C.z > 2.5 ? 1.6 : 1.0);
  vec3 q = vec3(p.x + B.x, p.y * 0.55, p.z + B.y) / feature + vec3(D.w * 0.137, B.z * 0.08, D.w * 0.071);
  float base = shapeAt(q) * profileOf(h, C.z);
  float cov = max(A.z, 0.02);
  float d = clamp((base - (1.0 - cov)) / cov, 0.0, 1.0);
  if (d <= 0.0) return 0.0;
  if (!cheap) {
    float det = detailAt(q * 6.0 + vec3(0.0, B.z * 0.3, 0.0));
    d = clamp(d - (1.0 - det) * C.x * 0.4 * (1.0 - d * 0.5), 0.0, 1.0);
  }
  return d * A.w;
}
float hgPhase(float c, float g) {
  float g2 = g * g;
  return (1.0 - g2) / (12.566370614 * pow(1.0 + g2 - 2.0 * g * c, 1.5));
}
void main() {
  vec3 dir = viewRay();
  float t0s[3];
  float t1s[3];
  int ids[3];
  int n = 0;
  for (int i = 0; i < 3; i++) {
    if (i >= uCount) break;
    vec4 A = layerA(i);
    float lo = A.x;
    float hi = A.x + A.y;
    float ta;
    float tb;
    if (abs(dir.y) < 1e-5) {
      if (uCamPos.y < lo || uCamPos.y > hi) continue;
      ta = 0.0;
      tb = 60000.0;
    } else {
      float a = (lo - uCamPos.y) / dir.y;
      float b = (hi - uCamPos.y) / dir.y;
      ta = max(min(a, b), 0.0);
      tb = max(a, b);
    }
    if (tb <= ta) continue;
    t0s[n] = ta;
    t1s[n] = tb;
    ids[n] = i;
    n++;
  }
  // 按远近排（最多三层）
  for (int a = 0; a < 2; a++) {
    for (int b = 0; b < 2; b++) {
      if (b + 1 < n && t0s[b] > t0s[b + 1]) {
        float s0 = t0s[b]; t0s[b] = t0s[b + 1]; t0s[b + 1] = s0;
        float s1 = t1s[b]; t1s[b] = t1s[b + 1]; t1s[b + 1] = s1;
        int si = ids[b]; ids[b] = ids[b + 1]; ids[b + 1] = si;
      }
    }
  }
  vec3 col = vec3(0.0);
  float T = 1.0;
  float jitter = cloudHash(gl_FragCoord.xy + uJitter);
  float cosTheta = dot(dir, uSunDir);
  float phase = mix(hgPhase(cosTheta, 0.62), hgPhase(cosTheta, -0.22), 0.32);
  for (int k = 0; k < 3; k++) {
    if (k >= n || T < 0.01) break;
    int i = ids[k];
    vec4 A = layerA(i);
    vec4 B = layerB(i);
    vec4 C = layerC(i);
    vec4 D = layerD(i);
    if (C.z > 1.5 && C.z < 2.5) {
      // 卷云：薄薄一层，按拉长的二维纹理取一次
      float t = (t0s[k] + t1s[k]) * 0.5;
      if (t > 90000.0) continue;
      vec3 p = uCamPos + dir * t;
      vec3 q = vec3((p.x + B.x) / (7000.0 * B.w), 0.31 + B.z * 0.04 + D.w * 0.05, (p.z + B.y) / (1800.0 * B.w));
      float cov = max(A.z, 0.02);
      float d = clamp((shapeAt(q) - (1.0 - cov)) / cov, 0.0, 1.0) * min(A.w, 1.5) * 0.55;
      float fade = exp(-t / 70000.0) * smoothstep(0.0, 0.06, abs(dir.y));
      vec3 c = uSunLight * (0.35 + phase * 3.0) * C.y + uAmbient;
      float a = clamp(d * fade * C.w, 0.0, 1.0);
      col += T * c * a;
      T *= 1.0 - a;
      continue;
    }
    float ta = t0s[k];
    float tb = min(t1s[k], ta + 45000.0);
    if (ta > 60000.0 || tb <= ta) continue;
    const int STEPS = 40;
    float dt = (tb - ta) / float(STEPS);
    float t = ta + dt * jitter;
    float sigma = 0.035;
    float lstep = A.y * 0.11;
    for (int s = 0; s < STEPS; s++) {
      vec3 p = uCamPos + dir * t;
      float d = densityAt(p, A, B, C, D, false);
      if (d > 0.003) {
        float ld = 0.0;
        for (int l = 1; l <= 4; l++) ld += densityAt(p + uSunDir * lstep * float(l), A, B, C, D, true);
        float Ts = exp(-ld * lstep * sigma * 0.7);
        float powder = 1.0 - exp(-d * 6.0);
        float h = clamp((p.y - A.x) / A.y, 0.0, 1.0);
        vec3 amb = uAmbient * mix(D.rgb, vec3(1.0), h);
        vec3 S = uSunLight * Ts * phase * 6.0 * C.y * mix(0.6, 1.0, powder) + amb;
        float fade = exp(-t / 38000.0) * C.w;
        float Tstep = exp(-d * sigma * dt);
        col += T * S * (1.0 - Tstep) * fade;
        T *= mix(1.0, Tstep, fade);
        if (T < 0.01) break;
      }
      t += dt;
    }
  }
  gl_FragColor = vec4(col, 1.0 - T);
}`

// ── 雨雪 ──

const PRECIP_FRAG = /* glsl */ `
${RAY_GLSL}
uniform float uTime;
uniform float uIntensity;
uniform float uWind;
uniform float uSpeed;
uniform float uSize;
uniform float uOpacity;
uniform float uKind;
float pHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
vec2 pHash2(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
void main() {
  vec3 dir = viewRay();
  float az = atan(dir.x, -dir.z);
  float el = asin(clamp(dir.y, -1.0, 1.0));
  float alpha = 0.0;
  bool rain = uKind < 0.5;
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float depth = 1.0 + fi * 0.85;
    float cells = (rain ? 70.0 : 42.0) * depth / uSize;
    vec2 uv = vec2(az, el) * cells;
    uv.x += uv.y * tan(uWind);
    uv.y += uTime * uSpeed * (rain ? 11.0 : 1.4) * cells / (depth * 6.0);
    if (!rain) uv.x += sin(uTime * 0.7 + fi * 2.1) * 0.6;
    vec2 cell = floor(uv);
    vec2 f = fract(uv);
    float r = pHash(cell + fi * 31.7);
    if (r > uIntensity) continue;
    vec2 o = pHash2(cell + fi * 7.3) * 0.8 + 0.1;
    if (rain) {
      float x = abs(f.x - o.x);
      float y = f.y - o.y * 0.4;
      float streak = smoothstep(0.045, 0.0, x) * smoothstep(0.0, 0.08, y) * smoothstep(0.62, 0.18, y);
      alpha += streak * (0.7 / depth);
    } else {
      vec2 c = vec2(o.x + 0.14 * sin(uTime * 1.3 + r * 6.283), o.y);
      float d = length(f - c);
      alpha += smoothstep(0.13, 0.025, d) * (0.95 / depth);
    }
  }
  alpha = clamp(alpha * uOpacity, 0.0, 1.0);
  vec3 col = rain ? vec3(0.78, 0.82, 0.88) : vec3(0.97);
  gl_FragColor = vec4(col * alpha, alpha);
}`

// ── 3D 噪声（云的形状）：32³ 的 Perlin-Worley（R）+ Worley（G），程序里只做一次 ──

let noiseTexture: THREE.Data3DTexture | null = null

function makeNoise(): THREE.Data3DTexture {
  const N = 32
  const data = new Uint8Array(N * N * N * 2)
  // 可平铺的格点：每个周期里的随机特征点 / 随机梯度
  const hash = (x: number, y: number, z: number, s: number): number => {
    let h = (x * 374761393 + y * 668265263 + z * 2147483647 + s * 1274126177) | 0
    h = Math.imul(h ^ (h >>> 13), 1274126177)
    h ^= h >>> 16
    return (h >>> 0) / 4294967296
  }
  const worley = (x: number, y: number, z: number, cells: number, seed: number): number => {
    const px = x * cells
    const py = y * cells
    const pz = z * cells
    const cx = Math.floor(px)
    const cy = Math.floor(py)
    const cz = Math.floor(pz)
    let best = 9
    for (let dz = -1; dz <= 1; dz += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const gx = cx + dx
          const gy = cy + dy
          const gz = cz + dz
          const wx = ((gx % cells) + cells) % cells
          const wy = ((gy % cells) + cells) % cells
          const wz = ((gz % cells) + cells) % cells
          const fx = gx + hash(wx, wy, wz, seed)
          const fy = gy + hash(wx, wy, wz, seed + 1)
          const fz = gz + hash(wx, wy, wz, seed + 2)
          const d = (fx - px) ** 2 + (fy - py) ** 2 + (fz - pz) ** 2
          if (d < best) best = d
        }
      }
    }
    return Math.min(1, Math.sqrt(best))
  }
  const fade = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10)
  const perlin = (x: number, y: number, z: number, cells: number, seed: number): number => {
    const px = x * cells
    const py = y * cells
    const pz = z * cells
    const ix = Math.floor(px)
    const iy = Math.floor(py)
    const iz = Math.floor(pz)
    const fx = px - ix
    const fy = py - iy
    const fz = pz - iz
    const grad = (gx: number, gy: number, gz: number, dx: number, dy: number, dz: number): number => {
      const wx = ((gx % cells) + cells) % cells
      const wy = ((gy % cells) + cells) % cells
      const wz = ((gz % cells) + cells) % cells
      const a = hash(wx, wy, wz, seed) * Math.PI * 2
      const b = hash(wx, wy, wz, seed + 7) * 2 - 1
      const r = Math.sqrt(1 - b * b)
      return Math.cos(a) * r * dx + Math.sin(a) * r * dy + b * dz
    }
    const u = fade(fx)
    const v = fade(fy)
    const w = fade(fz)
    const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
    const x00 = lerp(grad(ix, iy, iz, fx, fy, fz), grad(ix + 1, iy, iz, fx - 1, fy, fz), u)
    const x10 = lerp(grad(ix, iy + 1, iz, fx, fy - 1, fz), grad(ix + 1, iy + 1, iz, fx - 1, fy - 1, fz), u)
    const x01 = lerp(grad(ix, iy, iz + 1, fx, fy, fz - 1), grad(ix + 1, iy, iz + 1, fx - 1, fy, fz - 1), u)
    const x11 = lerp(grad(ix, iy + 1, iz + 1, fx, fy - 1, fz - 1), grad(ix + 1, iy + 1, iz + 1, fx - 1, fy - 1, fz - 1), u)
    return lerp(lerp(x00, x10, v), lerp(x01, x11, v), w)
  }
  for (let z = 0; z < N; z += 1) {
    for (let y = 0; y < N; y += 1) {
      for (let x = 0; x < N; x += 1) {
        const u = x / N
        const v = y / N
        const w = z / N
        const p = (perlin(u, v, w, 4, 11) * 0.6 + perlin(u, v, w, 8, 23) * 0.3 + perlin(u, v, w, 16, 37) * 0.1) * 0.5 + 0.5
        const wf = 1 - (worley(u, v, w, 4, 3) * 0.625 + worley(u, v, w, 8, 5) * 0.25 + worley(u, v, w, 16, 9) * 0.125)
        // Perlin-Worley：用 Worley 把 Perlin 压成一团团的（云的样子）
        const pw = Math.min(1, Math.max(0, (p - (1 - wf)) / Math.max(1e-3, wf) * 0.5 + p * 0.5))
        const detail = 1 - (worley(u, v, w, 6, 13) * 0.6 + worley(u, v, w, 12, 17) * 0.4)
        const k = (z * N * N + y * N + x) * 2
        data[k] = Math.round(pw * 255)
        data[k + 1] = Math.round(Math.min(1, Math.max(0, detail)) * 255)
      }
    }
  }
  const texture = new THREE.Data3DTexture(data, N, N, N)
  texture.format = THREE.RGFormat
  texture.type = THREE.UnsignedByteType
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.wrapR = THREE.RepeatWrapping
  texture.minFilter = THREE.LinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.generateMipmaps = false
  texture.colorSpace = THREE.NoColorSpace
  texture.needsUpdate = true
  return texture
}

function cloudNoise(): THREE.Data3DTexture {
  noiseTexture ??= makeNoise()
  return noiseTexture
}

// ── 大气参数（Preetham 的顶点部分，按太阳方向一次算好） ──

const TOTAL_RAYLEIGH = new THREE.Vector3(5.804542996261093e-6, 1.3562911419845635e-5, 3.0265902468824876e-5)
const MIE_CONST = new THREE.Vector3(1.8399918514433978e14, 2.7798023919660528e14, 4.0790479543861094e14)

function skyUniforms(): Record<string, THREE.IUniform> {
  return {
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunE: { value: 1000 },
    uSunfade: { value: 1 },
    uBetaR: { value: new THREE.Vector3() },
    uBetaM: { value: new THREE.Vector3() },
    uMieG: { value: 0.8 },
    uSkyBright: { value: 1 },
    uGround: { value: new THREE.Color(0.1, 0.1, 0.1) },
    uDiskCos: { value: -2 },
    uStars: { value: 0 }
  }
}

function applySky(uniforms: Record<string, THREE.IUniform>, atmosphere: AtmosphereDesc): void {
  const dir = new THREE.Vector3(...atmosphere.sun.direction).normalize()
  const sunfade = 1 - Math.min(1, Math.max(0, 1 - Math.exp(dir.y)))
  const zenithCos = Math.min(1, Math.max(-1, dir.y))
  const sunE = 1000 * Math.max(0, 1 - Math.exp(-((1.6110731556870734 - Math.acos(zenithCos)) / 1.5)))
  const rayleighCoefficient = atmosphere.rayleigh - (1 - sunfade)
  ; (uniforms.uSunDir.value as THREE.Vector3).copy(dir)
  uniforms.uSunE.value = sunE
  uniforms.uSunfade.value = sunfade
  ; (uniforms.uBetaR.value as THREE.Vector3).copy(TOTAL_RAYLEIGH).multiplyScalar(Math.max(0, rayleighCoefficient))
  const c = 0.2 * atmosphere.turbidity * 10e-18
  ; (uniforms.uBetaM.value as THREE.Vector3).copy(MIE_CONST).multiplyScalar(0.434 * c * atmosphere.mieCoefficient)
  uniforms.uMieG.value = atmosphere.mieDirectionalG
  uniforms.uSkyBright.value = atmosphere.brightness
  linearColor(atmosphere.ground, uniforms.uGround.value as THREE.Color)
  uniforms.uDiskCos.value = atmosphere.sun.disk && atmosphere.sun.size > 0 ? Math.cos(0.00931 * Math.max(0.05, atmosphere.sun.size)) : -2
  uniforms.uStars.value = atmosphere.stars
}

/** 没有天气大气时云用的默认太阳（高度 40°、偏右后方） */
const DEFAULT_SUN = new THREE.Vector3(0.45, 0.64, 0.62).normalize()

/** 云被照成什么颜色：太阳光（线性，乘了强度）和天光 */
function cloudLight(atmosphere: AtmosphereDesc | null): { sun: THREE.Vector3; light: THREE.Color; ambient: THREE.Color } {
  if (!atmosphere) return { sun: DEFAULT_SUN.clone(), light: new THREE.Color(1, 0.97, 0.92).multiplyScalar(1.1), ambient: new THREE.Color(0.32, 0.38, 0.48) }
  const sun = new THREE.Vector3(...atmosphere.sun.direction).normalize()
  const up = Math.min(1, Math.max(0, (sun.y + 0.05) / 0.35))
  const light = linearColor(atmosphere.sun.color).multiplyScalar(1.15 * up * atmosphere.brightness)
  const day = new THREE.Color(0.3, 0.38, 0.5)
  const dusk = new THREE.Color(0.28, 0.2, 0.22)
  const night = new THREE.Color(0.012, 0.016, 0.03)
  const ambient = dusk.clone().lerp(day, Math.min(1, Math.max(0, sun.y * 3)))
  ambient.lerp(night, Math.min(1, Math.max(0, -sun.y * 6))).multiplyScalar(atmosphere.brightness)
  return { sun, light, ambient }
}

const CLOUD_TYPE_INDEX: Record<CloudDesc['type'], number> = { cumulus: 0, stratus: 1, cirrus: 2, storm: 3 }

/**
 * 一个渲染器的天空 / 云 / 雨雪。每帧先 update(场景描述, 摄像机)，再按顺序画：
 * renderBackdrop（底：天空和云）→ 场景 → renderOverlay（雨雪）。environment() 给模型的环境光照。
 */
export class SkyRig {
  private readonly quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly skyScene = new THREE.Scene()
  private readonly cloudScene = new THREE.Scene()
  private readonly precipScene = new THREE.Scene()
  private readonly skyMaterial: THREE.ShaderMaterial
  private readonly cloudMaterial: THREE.ShaderMaterial
  private readonly precipMaterial: THREE.ShaderMaterial
  private cloudTarget: THREE.WebGLRenderTarget | null = null
  private pmrem: THREE.PMREMGenerator | null = null
  private envTarget: THREE.WebGLRenderTarget | null = null
  private envSig = ''
  private envScene: THREE.Scene | null = null
  private envMaterial: THREE.ShaderMaterial | null = null
  private sky = false
  private clouds = 0
  private precip = false
  private width = 1
  private height = 1
  private atmosphere: AtmosphereDesc | null = null

  constructor(private readonly renderer: THREE.WebGLRenderer, readonly tone: ToneUniforms) {
    const ray = (): Record<string, THREE.IUniform> => ({ uInvProj: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() } })
    const pass = { vertexShader: QUAD_VERT, depthTest: false, depthWrite: false }
    this.skyMaterial = new THREE.ShaderMaterial({
      ...pass,
      fragmentShader: SKY_FRAG,
      uniforms: {
        ...skyUniforms(),
        ...ray(),
        ...tone,
        uClouds: { value: null },
        uHasClouds: { value: 0 },
        uHasSky: { value: 1 },
        uRes: { value: new THREE.Vector2(1, 1) },
        uToonSky: { value: 0 },
        uToonTop: { value: new THREE.Color() },
        uToonHorizon: { value: new THREE.Color() },
        uToonGround: { value: new THREE.Color() }
      },
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      transparent: true
    })
    const zero = (): THREE.Vector4[] => [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()]
    this.cloudMaterial = new THREE.ShaderMaterial({
      ...pass,
      fragmentShader: CLOUD_FRAG,
      uniforms: {
        ...ray(),
        uNoise: { value: null },
        uCamPos: { value: new THREE.Vector3() },
        uSunDir: { value: new THREE.Vector3(0, 1, 0) },
        uSunLight: { value: new THREE.Color(1, 1, 1) },
        uAmbient: { value: new THREE.Color(0.3, 0.35, 0.45) },
        uCount: { value: 0 },
        uA: { value: zero() },
        uB: { value: zero() },
        uC: { value: zero() },
        uD: { value: zero() },
        uJitter: { value: 0 }
      },
      blending: THREE.NoBlending
    })
    this.precipMaterial = new THREE.ShaderMaterial({
      ...pass,
      fragmentShader: PRECIP_FRAG,
      uniforms: {
        ...ray(),
        uTime: { value: 0 },
        uIntensity: { value: 0.5 },
        uWind: { value: 0 },
        uSpeed: { value: 1 },
        uSize: { value: 1 },
        uOpacity: { value: 0.7 },
        uKind: { value: 0 }
      },
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      transparent: true
    })
    for (const [scene, material] of [
      [this.skyScene, this.skyMaterial],
      [this.cloudScene, this.cloudMaterial],
      [this.precipScene, this.precipMaterial]
    ] as const) {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material)
      mesh.frustumCulled = false
      scene.add(mesh)
    }
  }

  /** 这一帧画不画底（天空或云）：画的话 3D合成就不透明了（只有云时还是透明底） */
  get hasBackdrop(): boolean {
    return this.sky || this.clouds > 0
  }

  get hasOverlay(): boolean {
    return this.precip
  }

  /** 天空盖满整个画面（成片不再透出下面的轨道） */
  get opaque(): boolean {
    return this.sky
  }

  update(desc: SceneDesc, camera: THREE.Camera, width: number, height: number): void {
    const atmosphere = desc.atmosphere ?? null
    this.atmosphere = atmosphere
    this.width = Math.max(1, width)
    this.height = Math.max(1, height)
    // 卡通风格又开了卡通天空：画平涂渐变的天（顶替天气大气的物理天空）
    const toonSky = desc.render?.toon?.on ? (desc.render.toon.sky ?? null) : null
    this.sky = Boolean(atmosphere?.sky) || Boolean(toonSky)
    const layers = (desc.clouds ?? []).filter((item) => item.opacity > 0 && item.coverage > 0)
    this.clouds = layers.length
    this.precip = Boolean(atmosphere?.precip && atmosphere.precip.intensity > 0 && atmosphere.precip.opacity > 0)
    if (!this.sky && !this.clouds && !this.precip) return
    camera.updateMatrixWorld()
    const invProj = (camera as THREE.PerspectiveCamera).projectionMatrixInverse
    for (const material of [this.skyMaterial, this.cloudMaterial, this.precipMaterial]) {
      ; (material.uniforms.uInvProj.value as THREE.Matrix4).copy(invProj)
      ; (material.uniforms.uCamWorld.value as THREE.Matrix4).copy(camera.matrixWorld)
    }
    const s = this.skyMaterial.uniforms
    if (atmosphere) applySky(s, atmosphere)
    s.uHasSky.value = this.sky ? 1 : 0
    s.uToonSky.value = toonSky ? 1 : 0
    if (toonSky) {
      linearColor(toonSky.top, s.uToonTop.value as THREE.Color)
      linearColor(toonSky.horizon, s.uToonHorizon.value as THREE.Color)
      linearColor(toonSky.ground, s.uToonGround.value as THREE.Color)
    }
    s.uHasClouds.value = this.clouds ? 1 : 0
    ; (s.uRes.value as THREE.Vector2).set(this.width, this.height)
    if (this.clouds) {
      const c = this.cloudMaterial.uniforms
      c.uNoise.value = cloudNoise()
      // 场景是毫米，云按米算
      ; (c.uCamPos.value as THREE.Vector3).setFromMatrixPosition(camera.matrixWorld).multiplyScalar(0.001)
      const light = cloudLight(atmosphere)
      ; (c.uSunDir.value as THREE.Vector3).copy(light.sun)
      ; (c.uSunLight.value as THREE.Color).copy(light.light)
      ; (c.uAmbient.value as THREE.Color).copy(light.ambient)
      c.uCount.value = layers.length
      const A = c.uA.value as THREE.Vector4[]
      const B = c.uB.value as THREE.Vector4[]
      const C = c.uC.value as THREE.Vector4[]
      const D = c.uD.value as THREE.Vector4[]
      layers.forEach((layer, i) => {
        const shadow = linearColor(layer.shadowColor)
        ; (A[i] as THREE.Vector4).set(layer.altitude, layer.thickness, layer.coverage, layer.density)
        ; (B[i] as THREE.Vector4).set(layer.wind[0], layer.wind[1], layer.evolve, layer.scale)
        ; (C[i] as THREE.Vector4).set(layer.detail, layer.brightness, CLOUD_TYPE_INDEX[layer.type], layer.opacity)
        ; (D[i] as THREE.Vector4).set(shadow.r, shadow.g, shadow.b, layer.seed)
      })
      c.uJitter.value = ((desc.time ?? 0) * 37.17) % 97
    }
    const precip = atmosphere?.precip
    if (precip) {
      const p = this.precipMaterial.uniforms
      p.uTime.value = desc.time ?? 0
      p.uIntensity.value = precip.intensity
      p.uWind.value = (precip.wind * Math.PI) / 180
      p.uSpeed.value = precip.speed
      p.uSize.value = precip.size
      p.uOpacity.value = precip.opacity
      p.uKind.value = precip.kind === 'snow' ? 1 : 0
    }
  }

  /** 画底：先在半分辨率的浮点贴图上算云，再全屏画天空（叠上云）。画进渲染器当前的目标，不清屏 */
  renderBackdrop(target: THREE.WebGLRenderTarget | null): void {
    if (!this.hasBackdrop) return
    const r = this.renderer
    const autoClear = r.autoClear
    r.autoClear = false
    try {
      if (this.clouds) {
        const w = Math.max(1, Math.ceil(this.width / 2))
        const h = Math.max(1, Math.ceil(this.height / 2))
        if (!this.cloudTarget || this.cloudTarget.width !== w || this.cloudTarget.height !== h) {
          this.cloudTarget?.dispose()
          this.cloudTarget = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false })
          this.cloudTarget.texture.colorSpace = THREE.NoColorSpace
          this.cloudTarget.texture.minFilter = THREE.LinearFilter
          this.cloudTarget.texture.magFilter = THREE.LinearFilter
          this.cloudTarget.texture.generateMipmaps = false
        }
        r.setRenderTarget(this.cloudTarget)
        r.setClearColor(0x000000, 0)
        r.clear(true, false, false)
        r.render(this.cloudScene, this.quadCam)
        this.skyMaterial.uniforms.uClouds.value = this.cloudTarget.texture
      }
      r.setRenderTarget(target)
      r.render(this.skyScene, this.quadCam)
    } finally {
      r.autoClear = autoClear
    }
  }

  /** 雨雪：盖在最上面（画进渲染器当前的目标，不清屏） */
  renderOverlay(target: THREE.WebGLRenderTarget | null): void {
    if (!this.precip) return
    const r = this.renderer
    const autoClear = r.autoClear
    r.autoClear = false
    try {
      r.setRenderTarget(target)
      r.render(this.precipScene, this.quadCam)
    } finally {
      r.autoClear = autoClear
    }
  }

  /** 天空的环境光照（PMREM）；没有天空、关了「环境光照」返回 null */
  environment(): THREE.Texture | null {
    const atmosphere = this.atmosphere
    if (!atmosphere || !atmosphere.env.on) return null
    const round = (value: number, step: number): number => Math.round(value / step) * step
    const sig = [
      round(atmosphere.sun.elevation, 0.5),
      round(atmosphere.sun.azimuth, 1),
      round(atmosphere.turbidity, 0.1),
      round(atmosphere.rayleigh, 0.05),
      round(atmosphere.mieCoefficient * 1000, 0.1),
      round(atmosphere.mieDirectionalG, 0.01),
      round(atmosphere.brightness, 0.02),
      atmosphere.ground
    ].join('|')
    if (this.envTarget && sig === this.envSig) return this.envTarget.texture
    if (!this.envScene || !this.envMaterial) {
      this.envMaterial = new THREE.ShaderMaterial({ vertexShader: ENV_VERT, fragmentShader: ENV_FRAG, uniforms: skyUniforms(), side: THREE.BackSide, depthWrite: false })
      this.envScene = new THREE.Scene()
      const box = new THREE.Mesh(new THREE.BoxGeometry(100, 100, 100), this.envMaterial)
      box.frustumCulled = false
      this.envScene.add(box)
    }
    applySky(this.envMaterial.uniforms, atmosphere)
    this.pmrem ??= new THREE.PMREMGenerator(this.renderer)
    const next = this.pmrem.fromScene(this.envScene, 0, 0.1, 1000)
    this.envTarget?.dispose()
    this.envTarget = next
    this.envSig = sig
    return next.texture
  }

  dispose(): void {
    this.cloudTarget?.dispose()
    this.envTarget?.dispose()
    this.pmrem?.dispose()
    this.envMaterial?.dispose()
    for (const scene of [this.skyScene, this.cloudScene, this.precipScene, this.envScene]) {
      scene?.traverse((object) => (object as THREE.Mesh).geometry?.dispose())
    }
    this.skyMaterial.dispose()
    this.cloudMaterial.dispose()
    this.precipMaterial.dispose()
  }
}
