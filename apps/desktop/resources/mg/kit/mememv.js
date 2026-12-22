/**
 * 音乐场景 风格 1「表情包 low poly MV」引擎（three.js，ES 模块）。
 * 参考：参考/视频风格/表情包MV（6 条，逐帧读解在 tmp-audit/mv9/notes.md）——
 * 方块头贴表情包猫脸的 low poly 角色在各种超现实场景里跟着节拍跳舞，歌词一词一屏 / 逐字母打出 / 逐行叠加，
 * 字在三维场景里（有透视、会被角色挡住），4:3 圆角老电视边框 + 暗角 + 颗粒 + 辉光，结尾硬切黄白光晕 + 漂浮三角碎片。
 *
 *   <script type="module">
 *     import { mountMemeMV } from 'kb-mg://lib/mg/kit/mememv.js'
 *     MG.delay(mountMemeMV(MG.params.mv))
 *   </script>
 *
 * params.mv = {
 *   seed, bpm, beats:[秒…],
 *   cast: [{ id, kind:'cat'|'mouse'|'human', face:'cry'|'shock'|…, coat:'orange'|…, acc:['mohawk', …], silhouette, scale, photo:'素材名', focus:[x,y] }],
 *   shots: [{ t0, t1, scene, variant, grade, weather:'rain'|'snow'|'none', trans:'cut'|'fade'|'whip'|'wipe'|'tunnel'|'flash'|'fog'|'spin'|'dark',
 *             cam:{ size:'wide'|'mid'|'close'|'face', move:'static'|'push'|'pull'|'snapOut'|'orbit'|'rise'|'pan'|'run'|'approach'|'beat', angle:'eye'|'low'|'high', side:-1..1 },
 *             actors:[{ id, act, at:[x, z, y], yaw, path:'run'|'approach'|'cross'|'stride'|'rope' }], crowd, props:['drums'],
 *             text:{ style, layout, reveal:'whole'|'word'|'letter', enter:'drop'|'cut'|'pop'|'fly', exit:'cut'|'fly'|'spin', tilt:[rx, ry], depth },
 *             screens:[{ t, end, lines:[{ words:[{ t, text }], style }] }] }],
 *   end: { at, dur }, frame: true（圆角边框）
 * }
 * 时间全是场景内的秒；画面每一帧只由时间决定（MG.onRender(t)）。
 */
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { Pass } from 'three/addons/postprocessing/Pass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import * as K from './intro3d-kit.js'
import * as T from './mememv-tex.js'
import * as C from './mememv-cast.js'
import * as S from './mememv-scenes.js'
import * as X from './mememv-text.js'

const warn = (m) => {
  if (window.MG && typeof MG.warn === 'function') MG.warn(`表情包MV：${m}`)
}

// ── 调色 ───────────────────────────────────────────────────────────

const GRADES = {
  natural: { tint: [1, 1, 1], sat: 1.05, contrast: 1.05 },
  fire: { tint: [1.1, 0.9, 0.74], sat: 1.1, contrast: 1.18, lift: -0.01 },
  night: { tint: [0.88, 0.95, 1.12], sat: 0.95, contrast: 1.12 },
  nightWarm: { tint: [1.06, 0.92, 1.0], sat: 1.05, contrast: 1.1 },
  red: { tint: [1.08, 0.9, 0.9], sat: 1.12, contrast: 1.12 },
  romance: { tint: [1.08, 0.93, 1.02], sat: 1.05, contrast: 1.1 },
  mono: { tint: [1, 1, 1], sat: 1, contrast: 1.25, mono: 1 },
  monoRed: { tint: [1.12, 0.95, 0.95], sat: 1, contrast: 1.2, mono: 0.82 },
  stage: { tint: [1.16, 0.8, 0.88], sat: 1.15, contrast: 1.16 },
  warm: { tint: [1.1, 0.98, 0.84], sat: 1.05, contrast: 1.1 },
  airy: { tint: [1, 1, 1], sat: 0.7, contrast: 0.96, lift: 0.02 },
  dreamy: { tint: [1.04, 1.02, 0.98], sat: 0.96, contrast: 0.98, lift: 0.02 },
  mute: { tint: [0.98, 1, 1.02], sat: 0.55, contrast: 1.06 },
  cold: { tint: [0.93, 0.98, 1.08], sat: 0.8, contrast: 1.08 },
  neon: { tint: [1, 1, 1], sat: 1.3, contrast: 1.12 },
  nv: { tint: [0.55, 1.25, 0.55], sat: 1, contrast: 1.22, mono: 1, grain: 0.07 },
  dusk: { tint: [1.08, 0.95, 0.96], sat: 1.05, contrast: 1.06 },
  space: { tint: [1, 1, 1.04], sat: 1.15, contrast: 1.1 }
}
export const GRADE_KEYS = Object.keys(GRADES)

// ── 后期：两镜混合 + 模糊 + 色差 + 调色 + 暗角 + 颗粒 + 擦屏 / 光圈 + 结尾光晕 + 圆角边框 ──────────

const FinishShader = {
  uniforms: {
    tDiffuse: { value: null },
    tPrev: { value: null },
    uMix: { value: 0 },
    uRes: { value: new THREE.Vector2(1440, 1080) },
    uSeed: { value: 0 },
    uBlur: { value: new THREE.Vector2() },
    uRadial: { value: 0 },
    uChroma: { value: 0.0012 },
    uTint: { value: new THREE.Vector3(1, 1, 1) },
    uSat: { value: 1 },
    uContrast: { value: 1 },
    uLift: { value: 0 },
    uMono: { value: 0 },
    uVignette: { value: 0.42 },
    uGrain: { value: 0.035 },
    uFlash: { value: 0 },
    uFlashColor: { value: new THREE.Vector3(1, 1, 1) },
    uFade: { value: 0 },
    uWipeA: { value: 0 },
    uWipeB: { value: 0 },
    uIris: { value: 2 },
    uEnd: { value: 0 },
    uEndT: { value: 0 },
    uFrame: { value: 1 }
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform sampler2D tPrev;
    uniform float uMix, uSeed, uRadial, uChroma, uSat, uContrast, uLift, uMono, uVignette, uGrain, uFlash, uFade, uWipeA, uWipeB, uIris, uEnd, uEndT, uFrame;
    uniform vec2 uRes, uBlur; uniform vec3 uTint, uFlashColor;
    varying vec2 vUv;
    float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    vec3 tap(vec2 uv) {
      vec2 d = (uv - 0.5) * uChroma * 2.0 + vec2(uChroma, 0.0);
      vec3 c = vec3(texture2D(tDiffuse, uv + d).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - d).b);
      if (uMix > 0.0001) c = mix(c, texture2D(tPrev, uv).rgb, uMix);
      return c;
    }
    float sdTri(vec2 p, float r) {
      const float k = 1.7320508;
      p.x = abs(p.x) - r; p.y = p.y + r / k;
      if (p.x + k * p.y > 0.0) p = vec2(p.x - k * p.y, -k * p.x - p.y) / 2.0;
      p.x -= clamp(p.x, -2.0 * r, 0.0);
      return -length(p) * sign(p.y);
    }
    float sdRound(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
    void main() {
      vec2 uv = vUv;
      float asp = uRes.x / uRes.y;
      vec3 col;
      if (uEnd > 0.5) {
        // 结尾：黄白光晕（中间白、边缘黄绿）+ 几片淡黄三角碎片慢慢飘
        vec2 d = (uv - 0.5) * vec2(asp, 1.0);
        float r = length(d);
        col = mix(vec3(1.0, 1.0, 0.94), vec3(0.86, 0.9, 0.46), smoothstep(0.05, 0.85, r));
        col *= 1.0 + 0.04 * sin(uEndT * 30.0);
        for (int i = 0; i < 9; i++) {
          float fi = float(i);
          vec2 c = vec2(hash(vec2(fi, 1.3)) - 0.5, hash(vec2(fi, 7.1)) - 0.5) * vec2(asp * 0.9, 0.85);
          c += vec2(sin(uEndT * 0.6 + fi), cos(uEndT * 0.5 + fi * 1.7)) * 0.03;
          float a = fi * 1.3 + uEndT * (0.3 + hash(vec2(fi, 3.0)) * 0.5);
          vec2 p = d - c;
          p = mat2(cos(a), -sin(a), sin(a), cos(a)) * p;
          float s = 0.03 + hash(vec2(fi, 9.0)) * 0.07;
          float m = 1.0 - smoothstep(0.0, 0.004, sdTri(p, s));
          col = mix(col, vec3(1.0, 0.95, 0.55), m * 0.55);
        }
      } else {
        if (length(uBlur) > 0.0001 || uRadial > 0.0001) {
          vec3 acc = vec3(0.0); float ws = 0.0;
          for (int i = 0; i < 20; i++) {
            float k = float(i) / 19.0 - 0.5;
            vec2 off = uBlur * k - (uv - 0.5) * uRadial * (k + 0.5);
            float w = 1.0 - abs(k);
            acc += tap(clamp(uv + off, 0.001, 0.999)) * w; ws += w;
          }
          col = acc / ws;
        } else col = tap(uv);
        float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
        col = mix(col, vec3(l), uMono);
        col = mix(vec3(l), col, uSat);
        col = max((col - 0.18) * uContrast + 0.18 + uLift, 0.0);
        col *= uTint;
        vec2 d = (vUv - 0.5) * vec2(asp, 1.0);
        float vig = smoothstep(0.38, 1.0, length(d) * 1.05);
        col *= 1.0 - uVignette * vig;
        // 擦屏（黑块从右边推进来 / 往左边退出去）、光圈收拢
        float edge = 0.015;
        if (uWipeA > 0.0) col *= 1.0 - smoothstep(1.0 - uWipeA - edge, 1.0 - uWipeA + edge, vUv.x);
        if (uWipeB > 0.0) col *= smoothstep(uWipeB - edge, uWipeB + edge, vUv.x);
        if (uIris < 1.9) col *= 1.0 - smoothstep(uIris - 0.04, uIris + 0.02, length(d));
        col = mix(col, uFlashColor, clamp(uFlash, 0.0, 1.0));
        col *= 1.0 - clamp(uFade, 0.0, 1.0);
        float g = hash(vUv * uRes + uSeed * 91.7) - 0.5;
        col += g * uGrain * (0.4 + 0.6 * sqrt(max(l, 0.0)));
      }
      if (uFrame > 0.5) {
        // 4:3 老电视：黑色圆角边框，边缘往里压暗一点
        vec2 p = (vUv - 0.5) * vec2(asp, 1.0);
        float sd = sdRound(p, vec2(asp * 0.5 - 0.012, 0.5 - 0.012), 0.075);
        col *= 1.0 - smoothstep(-0.004, 0.0015, sd);
        col *= 0.82 + 0.18 * smoothstep(0.0, -0.06, sd);
      }
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `
}

/** 一个自定义 pass：把当前镜头（和要叠化的上一镜）画进来 */
class ShotPass extends Pass {
  constructor(fn) {
    super()
    this.fn = fn
    this.needsSwap = false
  }
  render(renderer, writeBuffer, readBuffer) {
    this.fn(renderer, readBuffer)
  }
}

// ── 节拍 ───────────────────────────────────────────────────────────

function makeBeat(P) {
  const beats = (Array.isArray(P.beats) ? P.beats : []).map(Number).filter((x) => Number.isFinite(x)).sort((a, b) => a - b)
  const bpm = Number(P.bpm) > 30 ? Number(P.bpm) : 110
  const len = 60 / bpm
  return (t) => {
    if (beats.length >= 4) {
      let lo = 0
      let hi = beats.length - 1
      if (t < beats[0]) {
        const pos = (t - beats[0]) / len
        const ph = pos - Math.floor(pos)
        return { pos, phase: ph, pulse: Math.exp(-ph * 5), len }
      }
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1
        if (beats[mid] <= t) lo = mid
        else hi = mid - 1
      }
      const b0 = beats[lo]
      const b1 = lo + 1 < beats.length ? beats[lo + 1] : b0 + len
      const ph = K.clamp01((t - b0) / Math.max(0.05, b1 - b0))
      return { pos: lo + ph, phase: ph, pulse: Math.exp(-ph * 5), len: b1 - b0 }
    }
    const pos = t / len
    const ph = pos - Math.floor(pos)
    return { pos, phase: ph, pulse: Math.exp(-ph * 5), len }
  }
}

// ── 镜头 ───────────────────────────────────────────────────────────

const FRAMES = {
  wide: { dist: 10, camY: 1.7, lookY: 1.5 },
  mid: { dist: 5.2, camY: 1.6, lookY: 1.45 },
  close: { dist: 3.2, camY: 1.78, lookY: 1.66 },
  face: { dist: 2.15, camY: 1.68, lookY: 1.64 }
}
const RUN_SPEED = 3.4
const FOV = 38

/** 这一镜的角色站位（还没算动作）：at → 世界坐标 */
function basePos(a, i, env, shot) {
  const spot = env.spots[i % env.spots.length] || [0, 0]
  const at = Array.isArray(a.at) && a.at.length >= 2 ? a.at : spot
  let x = Number(at[0]) || 0
  let z = Number(at[1]) || 0
  let y = Number(at[2]) || 0
  void shot
  if (env.onRope) {
    y = env.ropeY(x) - 0.02
    z = -1
  }
  if (env.floating && !(Array.isArray(a.at) && a.at.length >= 3)) y = Number(spot[2]) || 0.6
  return new THREE.Vector3(x, y, z)
}

function shotTarget(shot, env) {
  if (shot._target) return shot._target
  const pts = shot._bases.length ? shot._bases : [new THREE.Vector3(0, 0, 0)]
  const c = new THREE.Vector3()
  for (const p of pts) c.add(p)
  c.multiplyScalar(1 / pts.length)
  let spread = 0
  for (const p of pts) spread = Math.max(spread, Math.abs(p.x - c.x))
  shot._target = c
  shot._spread = spread
  return c
}

const _v = new THREE.Vector3()
const _up = new THREE.Vector3(0.8, 1.6, 0)
/** 算这一镜在 t 时的机位（extra = { yaw, roll, push } 转场叠加的） */
function placeCamera(cam, shot, env, t, B, extra) {
  const c = shot.cam || {}
  const size = FRAMES[c.size] ? c.size : 'mid'
  const fr = Object.assign({}, FRAMES[size], env.frame && env.frame[size])
  const u = (t - shot.t0) / Math.max(0.3, shot.t1 - shot.t0)
  const ue = K.clamp(u, -0.2, 1.25)
  const tg = shotTarget(shot, env).clone()
  let dist = fr.dist * (1 + Math.min(1.2, (shot._spread || 0) * (size === 'wide' ? 0.12 : 0.32)))
  let camY = fr.camY + tg.y
  let lookY = fr.lookY + tg.y
  if (c.angle === 'low') {
    camY = Math.max(tg.y + 0.35, camY - (size === 'wide' ? 1.2 : 0.9))
    lookY += 0.3
  } else if (c.angle === 'high') {
    camY += size === 'wide' ? 3.2 : 1.6
    lookY -= 0.2
  }
  let yaw = (Number(c.side) || 0) * 0.42
  const move = c.move || 'static'
  const k = K.easeInOut(K.clamp01(ue))
  if (move === 'static') dist *= 1 - 0.035 * ue
  else if (move === 'push') dist *= 1 - 0.26 * k
  else if (move === 'pull') dist *= 0.8 + 0.32 * k
  else if (move === 'snapOut') {
    const s = K.easeInOut5(K.seg(ue, 0.5, 0.72))
    dist *= 1 + 2.6 * s
    camY += 2.2 * s
  } else if (move === 'orbit') yaw += (ue - 0.5) * 0.55
  else if (move === 'rise') {
    camY += 1.8 * k
    lookY += 0.4 * k
  } else if (move === 'pan') tg.x += (ue - 0.5) * 3.2
  else if (move === 'run') tg.z += RUN_SPEED * (t - shot.t0)
  if (move === 'beat' || shot.beatCam) dist *= 1 - 0.05 * (B ? B.pulse : 0)
  if (extra) {
    yaw += extra.yaw || 0
    dist *= 1 - (extra.push || 0)
  }
  // 手持的一点晃动
  const n = Number(shot.shake ?? 1)
  const hx = K.noise1(t * 0.7 + shot.t0 * 3, 1) - 0.5
  const hy = K.noise1(t * 0.6 + shot.t0 * 5, 2) - 0.5
  cam.position.set(tg.x + Math.sin(yaw) * dist + hx * 0.05 * n * dist * 0.2, camY + hy * 0.04 * n, tg.z + Math.cos(yaw) * dist)
  _v.set(tg.x, lookY, tg.z)
  cam.lookAt(_v)
  if (extra && extra.roll) cam.rotateZ(extra.roll)
  cam.fov = Number(c.fov) || FOV
  cam.updateProjectionMatrix()
  cam.updateMatrixWorld()
  return dist
}

/** 每一镜开拍前算一次：角色基准位置（车里的坐座位）、开机时的机位（字按它摆在三维里） */
function prepareShot(shot, env, cam0, B) {
  if (shot._ready) return
  let seat = 0
  shot._bases = (shot.actors || []).map((a, i) => {
    if (env.seats && (a.act === 'sit' || a.act === 'drive') && !Array.isArray(a.at) && seat < env.seats.length) {
      const s = env.seats[seat++]
      return new THREE.Vector3(s[0], s[2], s[1])
    }
    const p = basePos(a, i, env, shot)
    if (a.path === 'approach') {
      // 从远处走到镜头前：基准位置就是终点（镜头按终点取景）
      return p
    }
    return p
  })
  shot._target = null
  // 跑步镜头机位跟着角色走：字挂在镜头上，不然会被甩在后面
  if (shot.cam && (shot.cam.move === 'run' || shot.cam.move === 'pan') && !shot.text.anchor) shot.text.anchor = 'camera'
  placeCamera(cam0, shot, env, Math.max(shot.t0, shot.t1 - 0.05), B(shot.t1), null)
  shot._camEnd = cam0.position.clone()
  const d = placeCamera(cam0, shot, env, shot.t0, B(shot.t0), null)
  shot._cam0 = { pos: cam0.position.clone(), quat: cam0.quaternion.clone(), dist: d }
  shot._ready = true
}

function actorPose(A, a, i, shot, env, t, B, cam) {
  const base = shot._bases[i]
  const p = base.clone()
  const u = K.seg(t, shot.t0, shot.t1)
  let act = a.act || 'dance'
  let yaw = Number(a.yaw) || 0
  if (a.path === 'approach' || (shot.cam && shot.cam.move === 'approach' && i === 0)) {
    p.z = base.z - 9 * (1 - u)
    act = act === 'run' ? 'run' : 'walk'
  } else if (a.path === 'cross') {
    p.x = base.x + (u - 0.5) * 9
    act = act === 'run' ? 'run' : 'walk'
    yaw = Math.PI / 2
  } else if (a.path === 'rope' && env.onRope) {
    p.x += (u - 0.5) * Math.min(2.2, (shot.t1 - shot.t0) * 0.72)
    p.y = env.ropeY(p.x) - 0.02
    yaw = Math.PI / 2
  } else if (a.path === 'stride') {
    yaw = Number(a.yaw ?? 0.58)
    const speed = act === 'run' ? 1.65 : 0.72
    const stride = (u - 0.5) * Math.min(2.6, (shot.t1 - shot.t0) * speed)
    p.x += Math.sin(yaw) * stride
    p.z += Math.cos(yaw) * stride
  } else if (a.path === 'run' || (shot.cam && shot.cam.move === 'run')) {
    p.z = base.z + RUN_SPEED * (t - shot.t0)
    act = 'run'
  }
  if (act === 'tumble' || act === 'float') p.y += env.floating ? 0 : 0.9
  A.root.position.copy(p)
  A.root.rotation.set(0, yaw, 0)
  if (env.onRope) A.root.rotation.z = 0
  void cam
  const beat = (act === 'dance' || act === 'shuffle') && i % 2 ? { ...B, pos: B.pos + 1 } : B
  C.poseActor(A, t, beat, act, { t: t - shot.t0, dur: shot.t1 - shot.t0 })
}

// ── 天气（挂在镜头上） ─────────────────────────────────────────────────

function makeWeather() {
  const N = 520
  const rainPos = new Float32Array(N * 6)
  const rainGeo = new THREE.BufferGeometry()
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3))
  const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: '#dfe6f0', transparent: true, opacity: 0.42, depthWrite: false, fog: false }))
  rain.frustumCulled = false
  const M = 380
  const snowPos = new Float32Array(M * 3)
  const snowGeo = new THREE.BufferGeometry()
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3))
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: '#ffffff', size: 0.05, map: T.glowTex(), transparent: true, depthWrite: false, fog: false, opacity: 0.9 }))
  snow.frustumCulled = false
  const group = new THREE.Group()
  group.add(rain, snow)
  return {
    group,
    update(kind, t) {
      rain.visible = kind === 'rain'
      snow.visible = kind === 'snow'
      if (kind === 'rain') {
        for (let i = 0; i < N; i++) {
          const x = (K.hash(i, 1) - 0.5) * 14
          const z = -1.5 - K.hash(i, 2) * 12
          const y = 5 - ((K.hash(i, 3) * 10 + t * (13 + K.hash(i, 4) * 5)) % 10)
          const L = 0.32 + K.hash(i, 5) * 0.25
          rainPos.set([x, y, z, x - 0.04, y - L, z], i * 6)
        }
        rainGeo.attributes.position.needsUpdate = true
      } else if (kind === 'snow') {
        for (let i = 0; i < M; i++) {
          const x = (K.hash(i, 6) - 0.5) * 12 + Math.sin(t * 0.7 + i) * 0.3
          const z = -1.2 - K.hash(i, 7) * 10
          const y = 4 - ((K.hash(i, 8) * 8 + t * (0.6 + K.hash(i, 9) * 0.6)) % 8)
          snowPos.set([x, y, z], i * 3)
        }
        snowGeo.attributes.position.needsUpdate = true
      }
    }
  }
}

// ── 转场 ───────────────────────────────────────────────────────────

/** 转场窗口：pre = 切点前几秒（作用在上一镜）、post = 切点后几秒（作用在这一镜） */
const TRANS = { cut: [0, 0], fade: [0, 0.22], whip: [0.1, 0.12], wipe: [0.25, 0.22], tunnel: [0.35, 0.2], flash: [0, 0.2], fog: [0.25, 0.3], spin: [0.12, 0.14], dark: [0.4, 0.08] }

function transFx(shots, i, t) {
  const fx = { yaw: 0, roll: 0, push: 0, blurX: 0, radial: 0, wipeA: 0, wipeB: 0, iris: 2, flash: 0, flashColor: null, fade: 0, mix: 0, prev: -1 }
  const cur = shots[i]
  const next = shots[i + 1]
  const dir = i % 2 ? 1 : -1
  // 这一镜开头（进）
  const tin = cur.trans || 'cut'
  const [, post] = TRANS[tin] || TRANS.cut
  if (post > 0 && t < cur.t0 + post && i > 0) {
    const k = K.seg(t, cur.t0, cur.t0 + post)
    if (tin === 'fade') {
      fx.mix = 1 - K.smooth(k)
      fx.prev = i - 1
    } else if (tin === 'whip') {
      fx.blurX = 0.2 * (1 - K.easeOut(k))
      fx.yaw = -dir * 0.6 * (1 - K.easeOut(k))
    } else if (tin === 'wipe') fx.wipeB = 1 - K.easeInOut(k)
    else if (tin === 'tunnel') {
      fx.iris = K.lerp(0, 1.4, K.easeOut(k))
      fx.radial = 0.12 * (1 - k)
    } else if (tin === 'flash') {
      fx.flash = 1 - K.easeOut(k)
      fx.flashColor = [1, 0.98, 0.92]
    } else if (tin === 'fog') {
      fx.flash = 0.9 * (1 - K.smooth(k))
      fx.flashColor = [0.94, 0.94, 0.94]
    } else if (tin === 'spin') {
      fx.roll = -0.9 * (1 - K.easeOut(k))
      fx.radial = 0.18 * (1 - k)
    } else if (tin === 'dark') fx.fade = 1 - k
  }
  // 这一镜结尾（出，给下一镜的转场让路）
  if (next) {
    const tout = next.trans || 'cut'
    const [pre] = TRANS[tout] || TRANS.cut
    if (pre > 0 && t >= next.t0 - pre) {
      const k = K.seg(t, next.t0 - pre, next.t0)
      if (tout === 'whip') {
        fx.blurX = Math.max(fx.blurX, 0.2 * K.easeIn(k))
        fx.yaw += dir * 0.6 * K.easeIn(k)
      } else if (tout === 'wipe') fx.wipeA = K.easeInOut(k)
      else if (tout === 'tunnel') {
        fx.iris = Math.min(fx.iris, K.lerp(1.4, 0, K.easeIn(k)))
        fx.radial = Math.max(fx.radial, 0.15 * k)
        fx.push = 0.35 * K.easeIn(k)
      } else if (tout === 'fog') {
        fx.flash = Math.max(fx.flash, 0.9 * K.smooth(k))
        fx.flashColor = [0.94, 0.94, 0.94]
      } else if (tout === 'spin') {
        fx.roll += 0.9 * K.easeIn(k)
        fx.radial = Math.max(fx.radial, 0.18 * k)
      } else if (tout === 'dark') fx.fade = Math.max(fx.fade, 0.96 * K.easeIn(k))
    }
  }
  return fx
}

// ── 素材 / 字体 ─────────────────────────────────────────────────────

function loadImage(url) {
  return new Promise((resolve) => {
    const im = new Image()
    im.crossOrigin = 'anonymous'
    im.onload = () => resolve(im)
    im.onerror = () => resolve(null)
    im.src = url
  })
}

async function loadFonts(styleKeys) {
  X.injectFonts()
  if (!document.fonts || typeof document.fonts.load !== 'function') return
  const list = X.styleFonts(styleKeys)
  list.push('400 64px "MV Bebas"')
  await Promise.all(list.flatMap((f) => ['AaBb', '歌词'].map((s) => document.fonts.load(f, s).catch(() => null))))
  await document.fonts.ready
}

/** 镜头表整理：按时间排好、补默认值 */
function normalizeShots(P, D, castIds) {
  const raw = (Array.isArray(P.shots) ? P.shots : []).filter((s) => s && typeof s === 'object')
  raw.sort((a, b) => (Number(a.t0) || 0) - (Number(b.t0) || 0))
  const out = raw.map((s, i) => {
    const t0 = Math.max(0, Number(s.t0) || 0)
    const nx = raw[i + 1]
    const t1 = Math.max(t0 + 0.2, Number(s.t1) || (nx ? Number(nx.t0) : D))
    const actors = (Array.isArray(s.actors) ? s.actors : []).filter((a) => a && castIds.has(String(a.id)))
    if (!actors.length && !s.noActors && castIds.size) actors.push({ id: [...castIds][0], act: 'dance' })
    const text = Object.assign({ style: 'white', layout: 'top', reveal: 'whole', enter: 'drop', exit: 'cut' }, s.text || {})
    if (!X.TEXT_STYLES[text.style]) text.style = 'white'
    if (!X.LAYOUTS[text.layout]) text.layout = 'top'
    if (!S.SCENES[s.scene]) {
      if (s.scene) warn(`没有场景「${s.scene}」，换成火墙`)
    }
    return Object.assign({}, s, {
      i,
      t0,
      t1,
      scene: S.SCENES[s.scene] ? s.scene : 'fireWall',
      cam: Object.assign({ size: 'mid', move: 'static', angle: 'eye', side: 0 }, s.cam || {}),
      actors,
      text,
      screens: (Array.isArray(s.screens) ? s.screens : []).filter((x) => x && Array.isArray(x.lines)).map((x) => Object.assign({}, x, { t: Number(x.t) || t0, end: Number(x.end) || t1 }))
    })
  })
  if (!out.length) out.push({ i: 0, t0: 0, t1: D, scene: 'fireWall', cam: { size: 'wide', move: 'push' }, actors: castIds.size ? [{ id: [...castIds][0], act: 'dance' }] : [], text: { style: 'white', layout: 'top', reveal: 'whole', enter: 'drop', exit: 'cut' }, screens: [] })
  return out
}

// ── 入口 ───────────────────────────────────────────────────────────

export async function mountMemeMV(params) {
  const P = params && typeof params === 'object' ? params : {}
  const cfg = (window.MG && MG.config) || {}
  const W = Number(cfg.width) || 1440
  const H = Number(cfg.height) || 1080
  const fps = Number(cfg.fps) || 30
  const D = Number(cfg.duration) || Number(P.duration) || 20
  const A = W / H
  const seed = (Number(P.seed) || 9527) >>> 0

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  canvas.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;display:block'
  document.body.style.margin = '0'
  document.body.style.background = '#000'
  document.body.appendChild(canvas)
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance', alpha: false })
  renderer.setPixelRatio(1)
  renderer.setSize(W, H, false)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  // 火光、霓虹、太阳都比 1 亮：中性色调映射压住高光（OutputPass 里做），基础色基本不变
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = 1
  const pmrem = new THREE.PMREMGenerator(renderer)
  const envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture

  // 角色表
  const castList = (Array.isArray(P.cast) ? P.cast : []).filter((c) => c && c.id)
  if (!castList.length) castList.push({ id: 'a', face: 'cry', coat: 'orange', acc: ['mohawk', 'spikeCollar'] })
  const castIds = new Set(castList.map((c) => String(c.id)))
  const shots = normalizeShots(P, D, castIds)
  const styles = new Set()
  for (const s of shots) {
    styles.add(s.text.style)
    for (const sc of s.screens) for (const ln of sc.lines) if (ln && ln.style) styles.add(ln.style)
  }

  // 等字体、照片贴图、用户的脸
  const ready = (async () => {
    await Promise.all([loadFonts([...styles].filter((k) => X.TEXT_STYLES[k])).catch(() => null), T.preloadFiles().catch(() => null)])
    for (const c of castList) {
      if (!c.photo) continue
      const url = window.MG && typeof MG.asset === 'function' ? MG.asset(String(c.photo)) : ''
      const im = url ? await loadImage(url) : null
      if (im) c._photo = T.photoFaceCanvas(im, String(c.photo), Array.isArray(c.focus) ? c.focus : null)
      else warn(`角色 ${c.id} 的脸「${c.photo}」没加载出来，用程序画的猫脸`)
    }
  })()
  if (window.MG && typeof MG.delay === 'function') MG.delay(ready)
  await ready

  const actors = new Map()
  const actorOf = (id) => {
    let A0 = actors.get(id)
    if (!A0) {
      const spec = castList.find((c) => String(c.id) === String(id))
      if (!spec) return null
      A0 = C.buildActor(Object.assign({}, spec, spec._photo ? { photo: spec._photo, photoKey: spec.photo } : {}))
      actors.set(id, A0)
    }
    return A0
  }
  const CROWD_FACES = ['shock', 'happy', 'smug', 'stare', 'blep', 'sad', 'grumpy']
  const CROWD_COATS = ['white', 'grey', 'black', 'cream', 'calico', 'ginger', 'brown']
  const crowdOf = (k) => {
    const id = `crowd${k}`
    let A0 = actors.get(id)
    if (!A0) {
      A0 = C.buildActor({ id, face: CROWD_FACES[(k + seed) % CROWD_FACES.length], coat: CROWD_COATS[(k * 3 + seed) % CROWD_COATS.length], acc: [['sunglasses'], ['cap'], [], ['headphones'], ['beads'], ['curly'], ['bowtie']][k % 7], scale: 0.72 })
      actors.set(id, A0)
    }
    return A0
  }
  let drums = null
  const envOf = (shot) => S.buildEnv(shot.scene, shot.variant, { envMap })
  const beat = makeBeat(P)
  const camera = new THREE.PerspectiveCamera(FOV, A, 0.05, 900)
  const cam0 = new THREE.PerspectiveCamera(FOV, A, 0.05, 900)
  const weather = makeWeather()
  camera.add(weather.group)

  // 字：每一镜里的第几屏 → 搭好的字（只留最近的十几屏）
  const screenCache = new Map()
  const screenOf = (shot, j) => {
    const key = `${shot.i}:${j}`
    let it = screenCache.get(key)
    if (!it) {
      const scr = shot.screens[j]
      const obj = X.buildScreen(scr, shot.text.style, shot.text.layout, A, shot.text.reveal, seed + shot.i * 31 + j, shot._fit || 1)
      const holder = new THREE.Group()
      holder.add(obj.group)
      it = { obj, holder }
      screenCache.set(key, it)
      if (screenCache.size > 14) {
        for (const [k2, v] of screenCache) {
          if (k2 === key) continue
          X.disposeScreen(v.obj)
          screenCache.delete(k2)
          if (screenCache.size <= 10) break
        }
      }
    }
    return it
  }
  const fwd = new THREE.Vector3()
  const tiltQ = new THREE.Quaternion()
  const tiltE = new THREE.Euler()

  /** 把第 i 镜在 t 时的样子画进 target */
  function drawShot(i, t, target, fx) {
    const shot = shots[i]
    const env = envOf(shot)
    const B = beat(t)
    prepareShot(shot, env, cam0, beat)
    placeCamera(camera, shot, env, t, B, fx)
    env.scene.add(camera)
    // 补光跟着镜头走（从机位斜上方打向角色）：夜景里黑猫的脸也看得清
    const fl = env.fillLight
    if (!fl.target.parent) env.scene.add(fl.target)
    if (fl.userData.base === undefined) fl.userData.base = fl.intensity
    fl.intensity = Math.max(fl.userData.base, 0.6)
    fl.position.copy(camera.position).add(_up)
    fl.target.position.copy(shotTarget(shot, env))
    fl.target.position.y += 1.4
    env.update(t, B, camera)
    // 角色
    env.slot.clear()
    shot.actors.forEach((a, k) => {
      const A0 = actorOf(a.id)
      if (!A0) return
      C.ensureProps(A0, a.act)
      actorPose(A0, a, k, shot, env, t, B, camera)
      env.slot.add(A0.root)
    })
    if (shot.crowd && env.crowd) {
      env.crowd.forEach((p, k) => {
        const A0 = crowdOf(k)
        A0.root.position.set(p[0], 0, p[1])
        A0.root.rotation.set(0, 0, 0)
        C.poseActor(A0, t, { pos: B.pos + (k % 2) * 0.5, phase: B.phase, pulse: B.pulse, len: B.len }, ['dance', 'handsUp', 'shuffle', 'jump', 'dance', 'clap', 'point'][k % 7], { t: t - shot.t0, dur: shot.t1 - shot.t0 })
        env.slot.add(A0.root)
      })
    }
    // 这一镜的道具（架子鼓）
    if (!env.dyn) {
      env.dyn = new THREE.Group()
      env.scene.add(env.dyn)
    }
    env.dyn.clear()
    if (Array.isArray(shot.props) && shot.props.includes('drums')) {
      if (!drums) drums = S.buildDrums()
      const drummer = shot.actors.findIndex((a) => a.act === 'drum')
      const p = drummer >= 0 ? shot._bases[drummer] : new THREE.Vector3(0, 0, -1.6)
      drums.position.set(p.x, 0, p.z + 0.75)
      env.dyn.add(drums)
    }
    // 天气
    const wk = shot.weather === 'none' ? null : shot.weather || env.weather
    weather.group.visible = Boolean(wk)
    if (wk) weather.update(wk, t)
    // 歌词：这一镜里现在是第几屏
    if (!env.textRoot) {
      env.textRoot = new THREE.Group()
      env.scene.add(env.textRoot)
    }
    env.textRoot.clear()
    const scrs = shot.screens
    let j = -1
    for (let k = 0; k < scrs.length; k++) if (t >= scrs[k].t - 1e-4 && t < scrs[k].end) j = k
    if (j >= 0) {
      const anchorCam = shot.text.anchor === 'camera'
      const pos = anchorCam ? camera.position : shot._cam0.pos
      const quat = anchorCam ? camera.quaternion : shot._cam0.quat
      const lay = shot.text.layout
      const dist = shot._cam0.dist
      // 字在角色前面一点（帽檐、头冠伸到脸前 0.8 左右，近景时字要在它们前面）
      const d = Number(shot.text.depth) > 0 ? Number(shot.text.depth) : lay === 'behind' ? dist * 1.35 : Math.max(0.9, Math.min(dist * 0.7, dist - 1.0))
      if (shot._fit === undefined) {
        // 镜头推近的一镜：按最后一刻镜头离字多远，先把字缩到推到底也不出框
        fwd.set(0, 0, -1).applyQuaternion(shot._cam0.quat)
        const p = shot._cam0.pos.clone().addScaledVector(fwd, d)
        shot._fit = anchorCam ? 1 : K.clamp(p.distanceTo(shot._camEnd) / d, 0.5, 1)
      }
      const it = screenOf(shot, j)
      const scr = scrs[j]
      const vh = 2 * d * Math.tan((FOV * Math.PI) / 360)
      fwd.set(0, 0, -1).applyQuaternion(quat)
      it.holder.position.copy(pos).addScaledVector(fwd, d)
      const tl = Array.isArray(shot.text.tilt) ? shot.text.tilt : [0, 0]
      tiltE.set(Number(tl[0]) || 0, Number(tl[1]) || 0, 0)
      it.holder.quaternion.copy(quat).multiply(tiltQ.setFromEuler(tiltE))
      it.holder.scale.setScalar(vh)
      const last = j === scrs.length - 1
      X.updateScreen(it.obj, t, { t0: scr.t, t1: scr.end, enter: scr.enter || shot.text.enter, exit: scr.exit || (last ? shot.text.exit : 'cut'), reveal: shot.text.reveal, A })
      env.textRoot.add(it.holder)
    }
    renderer.setRenderTarget(target)
    renderer.setClearColor(0x000000, 1)
    renderer.clear()
    renderer.render(env.scene, camera)
    return env
  }

  // 合成：镜头（+ 叠化的上一镜）→ 辉光 → 后期 → 输出
  const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 })
  const rtPrev = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 })
  const composer = new EffectComposer(renderer, rt)
  composer.setPixelRatio(1)
  composer.setSize(W, H)
  const frameState = { t: 0 }
  const endAt = P.end && Number(P.end.at) > 0 ? Number(P.end.at) : D - 0.5
  let curEnv = null
  const shotPass = new ShotPass((r, readBuffer) => {
    const t = frameState.t
    if (t >= endAt) {
      r.setRenderTarget(readBuffer)
      r.setClearColor(0x000000, 1)
      r.clear()
      return
    }
    const i = frameState.i
    const fx = frameState.fx
    if (fx.prev >= 0 && fx.mix > 0.001) drawShot(fx.prev, t, rtPrev, null)
    curEnv = drawShot(i, t, readBuffer, fx)
  })
  composer.addPass(shotPass)
  // 辉光只给真正发光的东西（火、灯、霓虹字）：阈值高于白字（白字画成 0.85）
  const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.3, 0.35, 0.92)
  composer.addPass(bloom)
  const finish = new ShaderPass(FinishShader)
  finish.uniforms.uRes.value.set(W, H)
  finish.uniforms.tPrev.value = rtPrev.texture
  composer.addPass(finish)
  composer.addPass(new OutputPass())
  const U = finish.uniforms

  function shotIndexAt(t) {
    let i = 0
    for (let k = 0; k < shots.length; k++) if (t >= shots[k].t0) i = k
    return i
  }

  function render(t) {
    const i = shotIndexAt(t)
    const fx = transFx(shots, i, t)
    frameState.t = t
    frameState.i = i
    frameState.fx = fx
    const shot = shots[i]
    const env = envOf(shot)
    const gr = GRADES[shot.grade] || GRADES[env.grade] || GRADES.natural
    U.uTint.value.set(gr.tint[0], gr.tint[1], gr.tint[2])
    U.uSat.value = gr.sat ?? 1
    U.uContrast.value = gr.contrast ?? 1
    U.uLift.value = gr.lift ?? 0
    U.uMono.value = gr.mono ?? 0
    U.uGrain.value = gr.grain ?? 0.035
    U.uVignette.value = 0.42
    U.uSeed.value = Math.floor(t * fps) * 0.618 + seed * 0.001
    U.uBlur.value.set(fx.blurX, 0)
    U.uRadial.value = fx.radial
    U.uChroma.value = 0.0012 + fx.blurX * 0.02 + fx.radial * 0.01
    U.uWipeA.value = fx.wipeA
    U.uWipeB.value = fx.wipeB
    U.uIris.value = fx.iris
    U.uFlash.value = fx.flash
    if (fx.flashColor) U.uFlashColor.value.set(fx.flashColor[0], fx.flashColor[1], fx.flashColor[2])
    U.uFade.value = fx.fade
    U.uMix.value = fx.prev >= 0 ? fx.mix : 0
    U.uEnd.value = t >= endAt ? 1 : 0
    U.uEndT.value = Math.max(0, t - endAt)
    U.uFrame.value = P.frame === false ? 0 : 1
    bloom.strength = 0.45 * (Number(env.bloom) || 0.55) * (Number(P.bloom) > 0 ? Number(P.bloom) : 1)
    composer.render()
    void curEnv
  }

  // 抽帧点：每一镜第一屏字落定之后
  const samples = shots.map((s) => {
    const first = s.screens[0]
    const want = first ? first.t + 0.45 : s.t0 + (s.t1 - s.t0) * 0.55
    return Math.max(s.t0 + 0.3, Math.min(s.t1 - 0.08, want))
  })
  window.__mgExtra = Object.assign({}, window.__mgExtra, {
    mememv: {
      shots: shots.map((s) => ({ t0: s.t0, t1: s.t1, scene: s.scene, size: s.cam.size, move: s.cam.move, actors: s.actors.map((a) => `${a.id}:${a.act || 'dance'}`), screens: s.screens.length })),
      cast: castList.map((c) => ({ id: c.id, face: c._photo ? `photo:${c.photo}` : c.face || 'cry', coat: c.coat || 'orange' }))
    },
    sampleTimes: samples.slice(0, 40),
    sampleSets: samples.map((t, k) => ({ shot: k, kind: 'mv', times: [t], calm: t, labels: [shots[k].scene] }))
  })

  render(0)
  if (window.MG && typeof MG.onRender === 'function') MG.onRender((t) => render(t))
  return { render, renderer }
}
