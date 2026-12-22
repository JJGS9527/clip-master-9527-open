/**
 * intro3d-finder.js —— 取景传送带：主画面就是「相机取景器里看到的画面」+ 一条像传送带一样走的真胶片（不画相机机身）。
 *
 * 世界单位：取景器画面在 z = 0，画面高 2（y ∈ [−1, 1]），宽 2A。镜头 fov 30°、距离 D 时正好看满一屏。
 *
 * - 取景器：整屏（或一大块圆角窗）放当前素材（着色器：两张素材按 cover 裁、换画面过渡 —— 快门帘 / 闪白 / 光圈 / 推拉 / 淡化 / 硬切，
 *   每换一张先虚后实对一下焦、慢慢推近一点，四周一圈电子取景器那种暗角），上面一层取景标记（画布逐帧重画）：
 *   数码录像 REC 时码、微单参数条 + 曝光标尺 + 对焦框（合焦变绿）、手机录像（红色计时 + 黄色对焦框 + 变焦档）、电影监视器、旁轴亮框…
 * - 胶片：真胶片贴图（齿孔透空、片边字、片基色，每格一张素材，intro3d-camera.js 的 filmAtlas），带子绕着两头的滚轴转一整圈（上面一段平直、
 *   两头弯下去、底下回程），像传送带一样一直在走；中间一圈亮色框 + 一对小三角是「片门」—— 走到片门那一格，就是取景器里正在放的那一张。
 *   传送带浮在取景器前面（z > 0），整组按透视缩回去，看起来还在版式算好的位置；底下一块软影子压在画面上。
 * - 结尾 outro:"fill"：胶片退出画面、取景器窗长满整屏、标记 / 暗角 / 调色淡掉，最后几帧是素材原样整屏（贴在镜头前，接正片不跳）；
 *   outro:"hold"：停在取景器 + 胶片上。
 *
 * - 简洁款（belt:"flat" + frame）：取景器就是一块带框的画面区域（细线 / 圆角 / 宽边 / 双线 / 四角标），胶片在框外（上下或左右），
 *   胶片是二维的：一条平的带子（不受光、没有反光 / 滚轴 / 影子，齿孔里是浅色平涂），镜头不晃、画面没有暗角。
 * - 画幅：横屏 / 竖屏 / 方屏 / 4:5 / 21:9 都按 finderLayout 自适应；胶片每一格的宽高比跟着取景画面走（竖屏是竖格子）。
 *
 * cfg：layout 版式（full 整屏取景 + 下方胶片 / stack 上框下胶片 / stack-up 上胶片下框 / stack-dual 上下各一条 / side 右侧竖胶片 /
 * side-l 左侧竖胶片 / side-dual 左右各一条 / dual 整屏 + 上下两条 / diag 斜穿），frame 取景框，gate 片门标记（box / line / none），
 * belt 传送带（roll 两头滚轴转回去 / through 平直穿出画面 / tilt 斜着看的传送带 / flat 二维平面），vf 取景标记，stock 胶片，dir 走向，motion run / step，
 * sw 换画面（shutter / flash / iris / slide / fade / cut），af 对焦（on / off），grade 调色（none / mono / warm / cool / contrast），
 * bg 背景（dark / blur / light，只有窗式版式看得到；P.colors.bg 给了就是纯色），outro fill / hold，lightbox 胶片背光，blur 走片动态模糊，speed 走片速度。
 * 颜色：P.colors.frame 取景框（和片门细框）颜色，P.colors.bg 背景纯色，P.colors.accent 片门亮框颜色。
 * 全部确定性（不碰 Math.random / Date）。
 */
import * as THREE from 'three'
import * as K from './intro3d-kit.js'
import { STOCKS, filmAtlas, drawHud } from './intro3d-camera.js'

const rect = (x0, y0, x1, y1) => ({ x0, y0, x1, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 })

/** 窗口宽高比夹在 [lo, hi]：太宽就收窄、太高就压扁（居中） */
function fitAspect(r, lo, hi) {
  const a = r.w / r.h
  if (a > hi) {
    const w = r.h * hi
    return rect(r.cx - w / 2, r.y0, r.cx + w / 2, r.y1)
  }
  if (a < lo) {
    const h = r.w / lo
    return rect(r.x0, r.cy - h / 2, r.x1, r.cy + h / 2)
  }
  return r
}

const REV = { rtl: 'ltr', ltr: 'rtl', btt: 'ttb', ttb: 'btt' }

/** 竖屏（含 4:5）放不下左右版式：换成对应的上下版式 */
const NARROW_SWAP = { side: 'stack', 'side-l': 'stack-up', 'side-dual': 'stack-dual' }
const INSET_KEYS = new Set(['stack', 'stack-up', 'stack-dual', 'side', 'side-l', 'side-dual'])

/**
 * 版式 → 取景器矩形 + 胶片带（rect、横竖、走向、结尾往哪退、斜角）；inset = 取景器是一块窗（四周看得到背景，胶片在框外）。
 * 上下：stack 胶片在下 / stack-up 胶片在上 / stack-dual 上下各一条；左右：side 胶片在右 / side-l 胶片在左 / side-dual 左右各一条。
 * 取景窗按画幅自适应：横屏夹在 1.2 : 1 到（2 或超宽画幅的 1.1 倍）之间，竖屏 0.5 到 1.1，左右版式 0.6 到 1.9；放不下的方向两边留背景。
 */
function finderLayout(key0, A, portrait, dir0) {
  const key = A < 0.95 && NARROW_SWAP[key0] ? NARROW_SWAP[key0] : key0
  const hdir = dir0 === 'ltr' ? 'ltr' : 'rtl'
  const vdir = dir0 === 'ttb' ? 'ttb' : 'btt'
  const films = []
  const horiz = (r, dir, exit, angle = 0) => films.push({ rect: r, vertical: false, dir, exit, angle })
  const vert = (r, dir, exit) => films.push({ rect: r, vertical: true, dir, exit, angle: 0 })
  let vf = rect(-A, -1, A, 1)
  let inset = false
  if (key === 'stack' || key === 'stack-up' || key === 'stack-dual') {
    inset = true
    const dual = key === 'stack-dual'
    const m = portrait ? 0.07 : 0.085
    const FW = (portrait ? 0.36 : 0.46) * (dual ? 0.8 : 1)
    const g = portrait ? 0.05 : 0.06
    const e = m * 0.55
    let top = 1 - m
    let bot = -1 + m
    if (key !== 'stack') {
      horiz(rect(-A, 1 - e - FW, A, 1 - e), dual ? REV[hdir] : hdir, [0, 1])
      top = 1 - e - FW - g
    }
    if (key !== 'stack-up') {
      horiz(rect(-A, -1 + e, A, -1 + e + FW), hdir, [0, -1])
      bot = -1 + e + FW + g
    }
    vf = rect(-A + m, bot, A - m, top)
    vf = portrait ? fitAspect(vf, 0.5, 1.1) : fitAspect(vf, 1.2, Math.max(2, A * 1.1))
  } else if (key === 'side' || key === 'side-l' || key === 'side-dual') {
    inset = true
    const dual = key === 'side-dual'
    const m = 0.085
    const FW = (A >= 1.5 ? 0.52 : 0.44) * (dual ? 0.82 : 1)
    const e = m * 0.55
    const g = 0.07
    let left = -A + m
    let right = A - m
    if (key !== 'side-l') {
      vert(rect(A - e - FW, -1, A - e, 1), vdir, [1, 0])
      right = A - e - FW - g
    }
    if (key !== 'side') {
      vert(rect(-A + e, -1, -A + e + FW, 1), dual ? REV[vdir] : vdir, [-1, 0])
      left = -A + e + FW + g
    }
    vf = fitAspect(rect(left, -1 + m, right, 1 - m), 0.6, 1.9)
  } else if (key === 'dual') {
    const FW = portrait ? 0.3 : 0.36
    const e = portrait ? 0.08 : 0.07
    horiz(rect(-A, 1 - e - FW, A, 1 - e), REV[hdir], [0, 1])
    horiz(rect(-A, -1 + e, A, -1 + e + FW), hdir, [0, -1])
  } else if (key === 'diag') {
    const FW = portrait ? 0.32 : 0.42
    const cy = portrait ? -0.48 : -0.4
    const L = Math.hypot(A, 1) * 1.15
    horiz(rect(-L, cy - FW / 2, L, cy + FW / 2), hdir, [0, -1], (portrait ? 11 : 8) * K.DEG)
  } else {
    const FW = portrait ? 0.34 : 0.44
    const cy = portrait ? -0.56 : -0.5
    horiz(rect(-A, cy - FW / 2, A, cy + FW / 2), hdir, [0, -1])
  }
  return { key: INSET_KEYS.has(key) || key === 'dual' || key === 'diag' ? key : 'full', vf, films, inset }
}

// ── 取景框（干净款：只有一圈框，画在画面外面）─────────────────────────

/** 框比画面每边多出来多少（世界单位）：框画在这一圈里 */
const FRAME_PAD = 0.08

/**
 * 取景框画布：画面区域在 (px0, py0, pw, ph)，k = 每个世界单位多少像素。
 * line 细线框 / round 圆角细线框 / thick 宽边（像相纸白边）/ double 双线框 / corners 只有四个角的取景标。
 */
function drawFrame(g, cw, chh, px0, py0, pw, ph, kind, k, col, rad) {
  g.clearRect(0, 0, cw, chh)
  g.strokeStyle = col
  g.fillStyle = col
  const u = (v) => v * k
  const ring = (o, t) => {
    g.beginPath()
    g.rect(px0 - o - t, py0 - o - t, pw + 2 * (o + t), ph + 2 * (o + t))
    g.rect(px0 - o, py0 - o, pw + 2 * o, ph + 2 * o)
    g.fill('evenodd')
  }
  if (kind === 'line') {
    ring(u(0.012), Math.max(1.5, u(0.006)))
  } else if (kind === 'round') {
    const o = u(0.014)
    g.lineWidth = Math.max(1.5, u(0.006))
    g.beginPath()
    g.roundRect(px0 - o, py0 - o, pw + 2 * o, ph + 2 * o, u(rad) + o)
    g.stroke()
  } else if (kind === 'thick') {
    ring(0, u(0.05))
  } else if (kind === 'double') {
    ring(0, u(0.014))
    ring(u(0.034), Math.max(1.2, u(0.004)))
  } else if (kind === 'corners') {
    const o = u(0.024)
    g.lineWidth = Math.max(2, u(0.009))
    g.lineCap = 'square'
    brackets(g, px0 - o, py0 - o, px0 + pw + o, py0 + ph + o, Math.min(pw, ph) * 0.12)
  }
}

// ── 传送带几何体 ───────────────────────────────────────────────────

/**
 * loop = 整圈：上面一段平直（z = 0，s = x，片门在 s = 0）→ 右边绕滚轴弯下去 → 底下回程（z = −2R）→ 左边绕上来；
 * 接缝放在回程正中间（被上面那段挡着）。不 loop = 一段平直的带子（两头穿出画面）。UV：u = s / 格距（mirror 反着取），v 0..1 横跨片宽。
 */
function beltGeometry(F, R, sh, pitch, mirror, loop) {
  const pts = []
  const add = (x, z, nx, nz, s) => pts.push({ x, z, nx, nz, s })
  const SF = 140
  const SC = 40
  const SR = 70
  const bottom = F + Math.PI * R
  if (loop) {
    for (let i = 0; i <= SR; i += 1) {
      const x = (-F * i) / SR
      add(x, -2 * R, 0, -1, -bottom - (x + F))
    }
    for (let i = 1; i <= SC; i += 1) {
      const p = (Math.PI * i) / SC
      add(-F - R * Math.sin(p), -R - R * Math.cos(p), -Math.sin(p), -Math.cos(p), -bottom + R * p)
    }
  }
  for (let i = loop ? 1 : 0; i <= SF; i += 1) {
    const x = -F + (2 * F * i) / SF
    add(x, 0, 0, 1, x)
  }
  if (loop) {
    for (let i = 1; i <= SC; i += 1) {
      const p = (Math.PI * i) / SC
      add(F + R * Math.sin(p), -R + R * Math.cos(p), Math.sin(p), Math.cos(p), F + R * p)
    }
    for (let i = 1; i <= SR; i += 1) {
      const x = F - (F * i) / SR
      add(x, -2 * R, 0, -1, bottom + (F - x))
    }
  }
  const P = []
  const N = []
  const U = []
  const idx = []
  pts.forEach((p, i) => {
    const u = (mirror ? -p.s : p.s) / pitch
    P.push(p.x, -sh / 2, p.z, p.x, sh / 2, p.z)
    N.push(p.nx, 0, p.nz, p.nx, 0, p.nz)
    U.push(u, 0, u, 1)
    if (i > 0) {
      const a = (i - 1) * 2
      const b = i * 2
      idx.push(a, b, a + 1, b, b + 1, a + 1)
    }
  })
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2))
  geo.setIndex(idx)
  return geo
}

/** 软影子遮罩：黑底上一块糊开的白方块（白占 0.6875），当 alphaMap 用 */
function softRectTex() {
  const c = K.mkCanvas(256, 256)
  const g = c.getContext('2d')
  g.fillStyle = '#000'
  g.fillRect(0, 0, 256, 256)
  g.filter = 'blur(14px)'
  g.fillStyle = '#fff'
  g.fillRect(40, 40, 176, 176)
  g.filter = 'none'
  return K.canvasTex(c, { color: false, mip: false })
}
const SOFT_IN = 176 / 256

// ── 取景器画面（着色器）─────────────────────────────────────────────

const FinderShader = {
  uniforms: {
    tA: { value: null },
    tB: { value: null },
    cA: { value: new THREE.Vector4(1, 1, 0, 0) },
    cB: { value: new THREE.Vector4(1, 1, 0, 0) },
    uK: { value: 0 },
    uMode: { value: 0 },
    uSize: { value: new THREE.Vector2(2, 2) },
    uRad: { value: 0 },
    uBorder: { value: 0 },
    uBorderCol: { value: new THREE.Color(1, 1, 1) },
    uInner: { value: 1 },
    uBlur: { value: 0 },
    uGrade: { value: 0 },
    uGradeK: { value: 0 },
    uDir: { value: new THREE.Vector2(1, 0) }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tA, tB;
    uniform vec4 cA, cB;
    uniform float uK, uRad, uBorder, uInner, uBlur, uGradeK;
    uniform int uMode, uGrade;
    uniform vec2 uSize, uDir;
    uniform vec3 uBorderCol;
    varying vec2 vUv;
    vec3 tapA(vec2 q) { return texture2D(tA, cA.zw + clamp(q, 0.0, 1.0) * cA.xy).rgb; }
    vec3 tapB(vec2 q) { return texture2D(tB, cB.zw + clamp(q, 0.0, 1.0) * cB.xy).rgb; }
    // 对焦没到位：两圈 8 个点 + 中心（按画面高算半径，横向除以宽高比 → 圆的）
    vec3 sampA(vec2 q) {
      if (uBlur < 0.002) return tapA(q);
      float asp = uSize.x / uSize.y;
      vec3 s = tapA(q) * 0.2;
      for (int i = 0; i < 8; i++) {
        float a = float(i) * 0.7853982;
        vec2 o = vec2(cos(a) / asp, sin(a)) * uBlur * 0.016;
        s += tapA(q + o) * 0.06 + tapA(q + o * 0.45) * 0.04;
      }
      return s;
    }
    vec3 sampB(vec2 q) {
      if (uBlur < 0.002) return tapB(q);
      float asp = uSize.x / uSize.y;
      vec3 s = tapB(q) * 0.2;
      for (int i = 0; i < 8; i++) {
        float a = float(i) * 0.7853982;
        vec2 o = vec2(cos(a) / asp, sin(a)) * uBlur * 0.016;
        s += tapB(q + o) * 0.06 + tapB(q + o * 0.45) * 0.04;
      }
      return s;
    }
    void main() {
      vec2 q = vUv;
      float asp = uSize.x / uSize.y;
      vec3 col = sampA(q);
      float k = uK;
      if (uMode == 1) {
        col = mix(col, sampB(q), smoothstep(0.0, 1.0, k));
      } else if (uMode == 2) {
        vec2 qb = q + uDir * (k - 1.0);
        vec2 qa = q + uDir * k;
        bool inB = k > 0.0 && qb.x >= 0.0 && qb.x <= 1.0 && qb.y >= 0.0 && qb.y <= 1.0;
        col = inB ? sampB(qb) : sampA(qa);
      } else if (uMode == 3) {
        float r = k < 0.5 ? 1.0 - k * 2.0 : (k - 0.5) * 2.0;
        vec2 d = (q - 0.5) * vec2(asp, 1.0);
        float ang = atan(d.y, d.x);
        float hex = cos(3.14159 / 6.0) / cos(mod(ang + 0.3, 3.14159 / 3.0) - 3.14159 / 6.0);
        float R = length(vec2(asp, 1.0)) * 0.52 * r * hex;
        vec3 src = k < 0.5 ? col : sampB(q);
        float inside = 1.0 - smoothstep(R - 0.006, R + 0.006, length(d));
        col = mix(vec3(0.012), src, inside);
      } else if (uMode == 4) {
        float c = k < 0.5 ? k * 2.0 : (1.0 - k) * 2.0;
        vec3 src = k < 0.5 ? col : sampB(q);
        float cov = max(step(1.0 - c * 0.5, q.y), step(q.y, c * 0.5));
        col = mix(src, vec3(0.015), cov);
      } else if (uMode == 5) {
        col = k >= 0.5 ? sampB(q) : col;
      } else if (uMode == 6) {
        vec3 src = k >= 0.5 ? sampB(q) : col;
        float f = 1.0 - abs(k - 0.5) * 2.0;
        col = mix(src, vec3(1.0), f * f * 0.9);
      }
      // 调色（线性空间）
      if (uGrade == 1) {
        float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
        col = mix(col, vec3(l), uGradeK);
      } else if (uGrade == 2) {
        col = mix(col, col * vec3(1.07, 0.98, 0.8) + vec3(0.012, 0.006, 0.0), uGradeK);
      } else if (uGrade == 3) {
        col = mix(col, col * vec3(0.88, 0.98, 1.1), uGradeK);
      } else if (uGrade == 4) {
        col = mix(col, clamp((col - 0.18) * 1.28 + 0.18, 0.0, 1.0), uGradeK);
      }
      // 圆角窗 + 细边 + 电子取景器那种四周暗角
      vec2 p = (vUv - 0.5) * uSize;
      vec2 dq = abs(p) - (uSize * 0.5 - vec2(uRad));
      float d = length(max(dq, 0.0)) + min(max(dq.x, dq.y), 0.0) - uRad;
      float aa = max(fwidth(d), 1e-5);
      float alpha = 1.0 - smoothstep(-aa, aa, d);
      float edge = 1.0 - smoothstep(0.0, min(uSize.x, uSize.y) * 0.1, -d);
      vec2 cc = (vUv - 0.5) * 2.0;
      col *= 1.0 - clamp(edge * 0.5 + dot(cc, cc) * 0.1, 0.0, 0.9) * uInner;
      if (uBorder > 0.0) col = mix(col, uBorderCol, smoothstep(-uBorder - aa, -uBorder + aa, d));
      gl_FragColor = vec4(col, alpha);
      #include <colorspace_fragment>
    }
  `
}

// ── 取景标记（画布）─────────────────────────────────────────────────

const monoFont = (s, px, wt = 600) => `${wt} ${px * s}px "JetBrains Mono","Consolas",monospace`
const pad2 = (v) => String(v).padStart(2, '0')

function thirds(g, w, h, s, alpha) {
  g.strokeStyle = `rgba(255,255,255,${alpha})`
  g.lineWidth = 1.3 * s
  for (const k of [1, 2]) {
    g.beginPath()
    g.moveTo((w * k) / 3, 0)
    g.lineTo((w * k) / 3, h)
    g.moveTo(0, (h * k) / 3)
    g.lineTo(w, (h * k) / 3)
    g.stroke()
  }
}

function brackets(g, x0, y0, x1, y1, L) {
  for (const [x, y, dx, dy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) {
    g.beginPath()
    g.moveTo(x + dx * L, y)
    g.lineTo(x, y)
    g.lineTo(x, y + dy * L)
    g.stroke()
  }
}

function battery(g, x, y, s, col) {
  g.strokeStyle = col
  g.fillStyle = col
  g.lineWidth = 2 * s
  g.strokeRect(x, y - 10 * s, 40 * s, 20 * s)
  g.fillRect(x + 40 * s, y - 4 * s, 4 * s, 8 * s)
  g.fillRect(x + 4 * s, y - 6 * s, 26 * s, 12 * s)
}

/** 微单电子取景器：顶部参数条、底部曝光标尺、三分线、对焦框（合焦变绿）、水平仪 */
function hudMirrorless(g, w, h, t, st, s) {
  const white = 'rgba(255,255,255,0.93)'
  const green = '#5dff86'
  thirds(g, w, h, s, 0.2)
  const bar = 50 * s
  for (const [y0, y1] of [[0, bar * 1.7], [h, h - bar * 1.7]]) {
    const lg = g.createLinearGradient(0, y0, 0, y1)
    lg.addColorStop(0, 'rgba(0,0,0,0.5)')
    lg.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = lg
    g.fillRect(0, Math.min(y0, y1), w, Math.abs(y1 - y0))
  }
  g.shadowColor = 'rgba(0,0,0,0.6)'
  g.shadowBlur = 4 * s
  g.font = monoFont(s, 24, 700)
  g.textBaseline = 'middle'
  const y = bar * 0.62
  const mx = Math.max(w * 0.035, 24 * s)
  g.strokeStyle = white
  g.lineWidth = 2 * s
  g.strokeRect(mx, y - 15 * s, 34 * s, 30 * s)
  g.fillStyle = white
  g.textAlign = 'center'
  g.fillText('M', mx + 17 * s, y + s)
  g.textAlign = 'left'
  let x = mx + 50 * s
  for (const it of ['1/125', 'F2.8', 'ISO 200']) {
    g.fillText(it, x, y)
    x += g.measureText(it).width + 26 * s
  }
  // 右边：电量、剩余张数、规格（从右往左排）
  let rx = w - mx - 44 * s
  battery(g, rx, y, s, white)
  g.textAlign = 'right'
  rx -= 14 * s
  const left = String(Math.max(0, 999 - (st.frame || 1))).padStart(3, '0')
  g.fillText(`[${left}]`, rx, y)
  rx -= g.measureText(`[${left}]`).width + 22 * s
  if (rx > x + 80 * s) g.fillText('4K 25p', rx, y)
  // 对焦框：找焦时大一圈、白色，合焦缩回来变绿
  const af = K.clamp01(st.af ?? 1)
  const bw = Math.min(w, h) * 0.17 * (1 + 0.22 * (1 - af))
  const bh = bw * 0.78
  const cx = w / 2
  const cy = h * 0.47
  g.strokeStyle = af >= 1 ? green : white
  g.lineWidth = 3 * s
  brackets(g, cx - bw / 2, cy - bh / 2, cx + bw / 2, cy + bh / 2, bw * 0.2)
  // 水平仪
  const tilt = K.noise1(t * 0.7, 11) * 0.6 * K.DEG
  g.strokeStyle = 'rgba(93,255,134,0.75)'
  g.lineWidth = 2 * s
  for (const sx of [-1, 1]) {
    const a = cx + sx * bw * 0.95
    const b = cx + sx * Math.min(w * 0.3, bw * 1.9)
    g.beginPath()
    g.moveTo(a, cy + (a - cx) * Math.tan(tilt))
    g.lineTo(b, cy + (b - cx) * Math.tan(tilt))
    g.stroke()
  }
  // 曝光标尺
  const by = h - bar * 0.7
  const span = Math.min(w * 0.46, 430 * s)
  g.strokeStyle = white
  g.fillStyle = white
  g.lineWidth = 2 * s
  g.font = monoFont(s, 17, 700)
  g.textAlign = 'center'
  for (let i = -9; i <= 9; i += 1) {
    const tx = cx + (i / 9) * (span / 2)
    const major = i % 3 === 0
    g.beginPath()
    g.moveTo(tx, by)
    g.lineTo(tx, by - (major ? 11 : 6) * s)
    g.stroke()
    if (major) g.fillText(String(Math.abs(i / 3)), tx, by + 13 * s)
  }
  g.fillText('−', cx - span / 2 - 18 * s, by - 4 * s)
  g.fillText('+', cx + span / 2 + 18 * s, by - 4 * s)
  const px = cx + K.noise1(t * 0.9, 5) * (span / 18) * 0.6
  g.beginPath()
  g.moveTo(px, by - 15 * s)
  g.lineTo(px - 7 * s, by - 25 * s)
  g.lineTo(px + 7 * s, by - 25 * s)
  g.fill()
  g.textAlign = 'left'
  g.font = monoFont(s, 20, 700)
  g.fillText('AF-C', mx, by - 6 * s)
  g.textAlign = 'right'
  g.fillText('RAW', w - mx, by - 6 * s)
  g.shadowBlur = 0
}

/** 手机录像：顶上红色计时、九宫格、黄色对焦框 + 曝光小太阳、底部变焦档 */
function hudPhone(g, w, h, t, st, s) {
  const yellow = '#ffd60a'
  thirds(g, w, h, s, 0.24)
  // 计时
  const sec = Math.floor(t)
  const label = `00:${pad2(Math.floor(sec / 60))}:${pad2(sec % 60)}`
  g.font = monoFont(s, 26, 700)
  g.textBaseline = 'middle'
  g.textAlign = 'center'
  const tw = g.measureText(label).width
  const ph = 40 * s
  const py = Math.max(h * 0.055, 34 * s)
  g.fillStyle = '#ff3b30'
  g.beginPath()
  g.roundRect(w / 2 - tw / 2 - 18 * s, py - ph / 2, tw + 36 * s, ph, ph / 2)
  g.fill()
  g.fillStyle = '#ffffff'
  g.fillText(label, w / 2, py + s)
  g.shadowColor = 'rgba(0,0,0,0.5)'
  g.shadowBlur = 4 * s
  g.font = monoFont(s, 20, 700)
  g.textAlign = 'left'
  g.fillText('HD · 30', Math.max(w * 0.04, 22 * s), py)
  g.textAlign = 'right'
  g.fillText('HDR', w - Math.max(w * 0.04, 22 * s), py)
  // 对焦框
  const af = K.clamp01(st.af ?? 1)
  const q = Math.min(w, h) * 0.2 * (1 + 0.28 * (1 - af))
  const cx = w / 2
  const cy = h * 0.47
  g.strokeStyle = yellow
  g.lineWidth = 2.6 * s
  g.globalAlpha = 0.55 + 0.45 * af
  g.strokeRect(cx - q / 2, cy - q / 2, q, q)
  g.beginPath()
  for (const [x, y, dx, dy] of [[cx, cy - q / 2, 0, 1], [cx, cy + q / 2, 0, -1], [cx - q / 2, cy, 1, 0], [cx + q / 2, cy, -1, 0]]) {
    g.moveTo(x, y)
    g.lineTo(x + dx * 9 * s, y + dy * 9 * s)
  }
  g.stroke()
  // 曝光小太阳
  if (af > 0) {
    g.globalAlpha = af
    const sx = cx + q / 2 + 24 * s
    const sy = cy - q * 0.08 + K.noise1(t * 0.6, 3) * q * 0.05
    g.lineWidth = 2 * s
    g.beginPath()
    g.moveTo(sx, cy - q / 2)
    g.lineTo(sx, sy - 14 * s)
    g.moveTo(sx, sy + 14 * s)
    g.lineTo(sx, cy + q / 2)
    g.stroke()
    g.fillStyle = yellow
    g.beginPath()
    g.arc(sx, sy, 6 * s, 0, K.TAU)
    g.fill()
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * K.TAU
      g.beginPath()
      g.moveTo(sx + Math.cos(a) * 9 * s, sy + Math.sin(a) * 9 * s)
      g.lineTo(sx + Math.cos(a) * 13 * s, sy + Math.sin(a) * 13 * s)
      g.stroke()
    }
  }
  g.globalAlpha = 1
  // 变焦档
  const zy = h - Math.max(h * 0.075, 52 * s)
  const chips = [['.5', -1], ['1×', 0], ['2', 1]]
  g.shadowBlur = 0
  for (const [txt, i] of chips) {
    const x = cx + i * 66 * s
    const r = (i === 0 ? 27 : 22) * s
    g.fillStyle = 'rgba(0,0,0,0.42)'
    g.beginPath()
    g.arc(x, zy, r, 0, K.TAU)
    g.fill()
    g.fillStyle = i === 0 ? yellow : 'rgba(255,255,255,0.92)'
    g.font = monoFont(s, i === 0 ? 21 : 18, 700)
    g.textAlign = 'center'
    g.fillText(txt, x, zy + s)
  }
}

/** 取景标记：微单 / 手机是这里画的，其余（数码录像 / 电影监视器 / 旁轴…）和机身取景器同一套（intro3d-camera.js 的 drawHud） */
function drawFinderHud(g, w, h, kind, t, st) {
  const s = Math.min(h, w * 0.5625) / 540
  if (kind === 'mirrorless' || kind === 'phone') {
    g.clearRect(0, 0, w, h)
    g.save()
    if (kind === 'mirrorless') hudMirrorless(g, w, h, t, st, s)
    else hudPhone(g, w, h, t, st, s)
    g.restore()
    return
  }
  drawHud(g, w, h, kind, t, { ...st, scale: s })
}

// ── 主体 ───────────────────────────────────────────────────────────

const SWITCH = { cut: [5, 0.04], fade: [1, 0.36], slide: [2, 0.32], iris: [3, 0.42], shutter: [4, 0.2], flash: [6, 0.24] }
const GRADES = { none: 0, mono: 1, warm: 2, cool: 3, contrast: 4 }
const ZOOM = 0.035

export async function buildFinder(ctx) {
  const { A, W, H, plan, media, seed, env, fov, D } = ctx
  const cfg = ctx.cfg
  const portrait = A < 1
  const L = finderLayout(String(cfg.layout || 'full'), A, portrait, String(cfg.dir || 'rtl'))
  const full = cfg.outro !== 'hold'
  let vfKind = String(cfg.vf || 'digital')
  // 2.39 遮幅放在竖屏整屏上几乎全黑：竖屏换成数码录像标记
  if (portrait && vfKind === 'cine') vfKind = 'digital'
  const belt = ['roll', 'through', 'tilt', 'flat'].includes(String(cfg.belt)) ? String(cfg.belt) : 'roll'
  // flat = 二维：胶片是一条平的带子（不受光、没有反光 / 滚轴 / 影子），镜头不晃，取景画面没有暗角 —— 整个画面是平面设计的感觉
  const flat = belt === 'flat'
  const HEX = /^#[0-9a-f]{6}$/i
  const userCol = (k) => (typeof ctx.P.colors?.[k] === 'string' && HEX.test(ctx.P.colors[k]) ? ctx.P.colors[k] : '')
  const bgHex = userCol('bg')
  const bgKind = bgHex ? 'solid' : ['blur', 'dark', 'light'].includes(String(cfg.bg)) ? String(cfg.bg) : 'dark'
  const bgLight = bgKind === 'light' || (bgKind === 'solid' && new THREE.Color(bgHex).getHSL({ h: 0, s: 0, l: 0 }).l > 0.6)
  // 取景框：auto = 原来那样（窗式版式一道细边 + 小圆角）；其余是干净的框，画在画面外面
  const frameKind = ['line', 'round', 'thick', 'double', 'corners', 'none'].includes(String(cfg.frame)) ? String(cfg.frame) : 'auto'
  const frameCol = userCol('frame') || (bgLight ? '#1c1c1e' : '#f3f3f1')
  // 片门：box 亮色框 + 一对小三角 / line 一道和取景框同色的细框 / none 不标
  const gateKind = ['box', 'line', 'none'].includes(String(cfg.gate)) ? String(cfg.gate) : 'box'
  const afOn = cfg.af === 'on'
  const grade = GRADES[String(cfg.grade || 'none')] || 0
  const [swMode, swDur] = SWITCH[String(cfg.sw || 'shutter')] || SWITCH.shutter
  const accent = new THREE.Color(ctx.colors.accent)
  ctx.titleMode = 'rise'
  ctx.titleFont = 'bold'
  ctx.titlePos = L.key === 'stack-up' ? 'lower' : L.key === 'dual' || L.key === 'stack-dual' ? 'center' : 'upper'

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(bgKind === 'solid' ? bgHex : bgKind === 'light' ? '#e4e0d8' : '#09090a')
  scene.environment = env
  scene.environmentIntensity = 0.55
  const camera = new THREE.PerspectiveCamera(fov, A, 0.02, 60)
  scene.add(camera)
  scene.add(new THREE.HemisphereLight('#ffffff', '#1d1d22', 0.75))
  const key = new THREE.DirectionalLight('#fff3e4', 1.6)
  key.position.set(-2.2, 2.8, 5)
  scene.add(key)

  // ── 时间 ──
  const marks = Array.isArray(plan.marks) ? plan.marks : []
  const run = plan.beats.run || { at: 0.35, end: plan.total - 1.5 }
  const outro = plan.beats.outro || { at: run.end, end: plan.total }
  const oDur = Math.max(0.05, outro.end - outro.at)
  const slot = marks.length > 1 ? marks[1].at - marks[0].at : Math.max(0.3, (marks[0]?.at ?? run.end) - run.at)
  const step = cfg.motion === 'step'
  const adv = Math.min(0.3, slot * 0.45)
  /**
   * 片门那一格走了几格：片门里大半格是哪一张，取景器里就是哪一张 ——
   * 第 k 次换画面（marks[k−1].at）正好是第 k 格过了片门中线（位置 k − 0.5）。
   * step：每一格的挪动以换画面那一刻为中点；run：开头半格慢慢起步，之后匀速，走片结束时第 S 格正好停在片门正中，再滑一点点停下。
   */
  function filmPos(t) {
    if (!marks.length) return 0
    if (step) {
      let p = 0
      for (let k = 0; k < marks.length; k += 1) {
        const m = marks[k]
        const a = m.at - adv / 2
        if (t >= a + adv) p = k + 1
        else if (t > a) {
          p = k + K.easeInOut((t - a) / adv)
          break
        } else break
      }
      return p
    }
    const u = (t - run.at) / slot
    if (u <= 0) return 0
    if (u < 1) return 0.5 * u * u
    const uEnd = (run.end - run.at) / slot
    if (u <= uEnd) return u - 0.5
    // 减速停下：多走 0.3 格（速度连续），这一格还大半在片门里
    const k = K.seg(t, run.end, run.end + 0.6 * slot)
    return uEnd - 0.5 + 0.3 * (1 - (1 - k) * (1 - k))
  }

  // ── 背景（窗式版式才看得到）──
  let bgA = null
  let bgB = null
  let blurTex = null
  if (L.inset) {
    const zb = -0.6
    const kb = ((D * 1.04 - zb) / D) * 1.08
    const geo = new THREE.PlaneGeometry(2 * A * kb, 2 * kb)
    if (bgKind === 'blur') {
      blurTex = media.map((m) => {
        const bw = 256
        const bh = Math.max(16, Math.round(bw / A))
        const c = K.mkCanvas(bw, bh)
        const g = c.getContext('2d')
        g.filter = 'blur(9px)'
        K.drawCover(g, m.still, -24, -24, bw + 48, bh + 48, m.focus)
        g.filter = 'none'
        return K.canvasTex(c, { mip: false })
      })
      const mk = (op, z) => {
        const mat = new THREE.MeshBasicMaterial({ map: blurTex[0], color: new THREE.Color(0.16, 0.16, 0.16), toneMapped: false, transparent: true, opacity: op, depthWrite: false })
        const mesh = new THREE.Mesh(geo, mat)
        mesh.position.z = z
        mesh.renderOrder = -3
        scene.add(mesh)
        return mesh
      }
      bgA = mk(1, zb)
      bgB = mk(0, zb + 0.002)
    } else if (bgKind === 'solid') {
      // colors.bg：一块纯色（平面设计那种，不加渐变）
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(bgHex), toneMapped: false }))
      mesh.position.z = zb
      scene.add(mesh)
    } else {
      const c = K.mkCanvas(512, 512)
      const g = c.getContext('2d')
      const rg = g.createRadialGradient(256, 236, 20, 256, 256, 380)
      if (bgKind === 'light') {
        rg.addColorStop(0, '#f3f0ea')
        rg.addColorStop(1, '#cfc9be')
      } else {
        rg.addColorStop(0, '#1f1f23')
        rg.addColorStop(1, '#060607')
      }
      g.fillStyle = rg
      g.fillRect(0, 0, 512, 512)
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: K.canvasTex(c, { mip: false }), toneMapped: false }))
      mesh.position.z = zb
      scene.add(mesh)
    }
  }
  const soft = softRectTex()

  // ── 取景器画面 + 标记 ──
  const vf0 = L.vf
  const framed = L.inset && frameKind !== 'auto'
  const radius0 = !L.inset ? 0 : frameKind === 'auto' ? Math.min(vf0.w, vf0.h) * 0.03 : frameKind === 'round' ? Math.min(vf0.w, vf0.h) * 0.045 : 0
  const border0 = L.inset && frameKind === 'auto' ? 0.006 : 0
  // 二维款取景画面不加电子取景器那圈暗角（平的）
  const inner0 = flat ? 0 : 1
  const screenMat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.clone(FinderShader.uniforms),
    vertexShader: FinderShader.vertexShader,
    fragmentShader: FinderShader.fragmentShader,
    transparent: true,
    depthWrite: false,
    toneMapped: false
  })
  const U = screenMat.uniforms
  U.uGrade.value = grade
  U.uBorderCol.value.set(frameCol)
  const sd = String(cfg.dir || 'rtl')
  const slideDir = sd === 'ltr' ? [-1, 0] : sd === 'btt' ? [0, -1] : sd === 'ttb' ? [0, 1] : [1, 0]
  U.uDir.value.set(slideDir[0], slideDir[1])
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), screenMat)
  screen.renderOrder = 0
  scene.add(screen)
  let vfShadow = null
  if (L.inset && !flat) {
    vfShadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: soft, transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false }))
    vfShadow.renderOrder = -1
    scene.add(vfShadow)
  }
  // 干净的取景框：一张比画面每边大 FRAME_PAD 的透明画布，框画在画面外面那一圈（只画一次）
  let frameMesh = null
  if (framed && frameKind !== 'none') {
    const kpx = W / (2 * A)
    const fw = Math.round(Math.min(4096, (vf0.w + 2 * FRAME_PAD) * kpx))
    const fh = Math.round(Math.min(4096, (vf0.h + 2 * FRAME_PAD) * kpx))
    const fc = K.mkCanvas(fw, fh)
    const k2 = fw / (vf0.w + 2 * FRAME_PAD)
    drawFrame(K.ctx2d(fc), fw, fh, FRAME_PAD * k2, FRAME_PAD * k2, vf0.w * k2, vf0.h * k2, frameKind, k2, frameCol, radius0)
    frameMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: K.canvasTex(fc, { mip: false }), transparent: true, depthWrite: false, toneMapped: false }))
    frameMesh.renderOrder = 1
    scene.add(frameMesh)
  }
  const hudW = Math.round(K.clamp((W * vf0.w) / (2 * A), 320, 2048))
  const hudH = Math.round((hudW * vf0.h) / vf0.w)
  const hudCanvas = K.mkCanvas(hudW, hudH)
  const hudG = K.ctx2d(hudCanvas)
  const hudTex = K.canvasTex(hudCanvas, { mip: false })
  const hudMat = new THREE.MeshBasicMaterial({ map: hudTex, transparent: true, depthWrite: false, toneMapped: false })
  const hud = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), hudMat)
  hud.renderOrder = 1
  scene.add(hud)
  const animatedHud = !['clean', 'rangefinder', 'tlr', 'vintage'].includes(vfKind)

  // ── 胶片传送带 ──
  const M = media.length
  const darkMetal = new THREE.MeshStandardMaterial({ color: '#2a2b2f', metalness: 0.85, roughness: 0.35 })
  const chrome = K.trimMaterial('chrome')
  const accentMat = new THREE.MeshBasicMaterial({ color: accent, toneMapped: false, transparent: true, opacity: 0.96, depthWrite: false })
  const films = []
  // 胶片每一格的宽高比跟着取景画面走（竖屏是竖格子、方屏是方格子，片门那一格就是取景器里那张的缩小版）；中画幅保持方格
  const stock0 = STOCKS[String(cfg.stock || 'slide')] || STOCKS.slide
  const stock = stock0 === STOCKS.medium ? stock0 : { ...stock0, ratio: K.clamp(vf0.w / vf0.h, 0.62, 1.8) }
  for (const f of L.films) {
    const st = stock
    const along = f.vertical ? f.rect.h : f.rect.w
    const across = f.vertical ? f.rect.w : f.rect.h
    const sh = across * 0.86
    const loop = !flat && belt !== 'through'
    const R = sh * 0.36
    // 整组浮在取景器前面 zc，按透视缩 kz：组里的长度 = 取景器平面上看到的长度（二维款贴着画面，几乎不缩）
    const zc = flat ? 0.003 : loop ? 2.25 * R + 0.06 : 0.06
    const kz = (D - zc) / D
    // 斜着的那条短一截：近的那头透视放大，不收短会冲出画面
    const F = belt === 'tilt' ? along * 0.4 - R * 1.3 : loop ? along / 2 - R * 1.3 : along / 2 + 0.3
    const sideways = f.vertical
    const imgAcross = sh * st.across * (sideways ? 0.97 : 1)
    const pitch = sideways ? imgAcross / st.ratio + sh * st.gap : imgAcross * st.ratio + sh * st.gap
    const len = loop ? 4 * F + 2 * Math.PI * R : 2 * F
    const visible = Math.ceil(len / pitch) + 3
    const nL = Math.max(M, Math.ceil(visible / M) * M)
    const crossPx = Math.round(K.clamp(((H * sh) / 2) * 1.25, 160, 420))
    let pitchPx = Math.round((crossPx * pitch) / sh)
    if (pitchPx * nL > 16000) pitchPx = Math.floor(16000 / nL)
    const mirror = !f.vertical && f.dir === 'ltr'
    const rotDir = f.vertical ? (f.dir === 'ttb' ? 1 : -1) : 0
    const atlas = filmAtlas(ctx, f, st, nL, crossPx, pitchPx, rotDir * (Math.PI / 2), mirror, sideways)
    const tex = K.canvasTex(atlas, { repeat: [1 / nL, 1] })
    tex.wrapT = THREE.ClampToEdgeWrapping
    let blurTexF = null
    if (cfg.blur) {
      const bc = K.mkCanvas(atlas.width, atlas.height)
      const bg = bc.getContext('2d')
      for (let k = -6; k <= 6; k += 1) {
        bg.globalAlpha = 1 / 9
        bg.drawImage(atlas, k * pitchPx * 0.06, 0)
      }
      bg.globalAlpha = 1
      blurTexF = K.canvasTex(bc, { repeat: [1 / nL, 1] })
      blurTexF.wrapT = THREE.ClampToEdgeWrapping
    }
    // 二维款：不受光的贴图（颜色就是贴图本身，没有高光 / 环境反射）
    const filmMat = flat
      ? new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, toneMapped: false })
      : new THREE.MeshStandardMaterial({
        map: tex,
        alphaTest: 0.5,
        side: THREE.DoubleSide,
        roughness: 0.32,
        metalness: 0,
        emissive: new THREE.Color('#ffffff'),
        emissiveMap: tex,
        emissiveIntensity: cfg.lightbox ? 0.95 : 0.42,
        envMapIntensity: 0.5
      })
    const group = new THREE.Group()
    const base = new THREE.Vector3(f.rect.cx * kz, f.rect.cy * kz, zc)
    group.position.copy(base)
    group.scale.setScalar(kz)
    group.rotation.z = f.vertical ? (f.dir === 'ttb' ? Math.PI / 2 : -Math.PI / 2) : f.angle
    if (belt === 'tilt') {
      // 斜着看的传送带：一头近一头远，滚轴、底下回程都看得到
      group.rotation.x = -0.3
      group.rotation.y = (f.dir === 'ltr' ? 1 : -1) * 0.28
    }
    group.add(new THREE.Mesh(beltGeometry(F, R, sh, pitch, mirror, loop), filmMat))
    // 带子里面一块垫板（齿孔里透出它；灯箱款是亮的；二维款是一块浅色平涂 —— 平面胶片图形那种黑底浅色齿孔）
    if (loop || cfg.lightbox || flat) {
      const bedMat = cfg.lightbox
        ? new THREE.MeshBasicMaterial({ color: new THREE.Color('#f6f1e6').multiplyScalar(1.12), toneMapped: false })
        : flat
          ? new THREE.MeshBasicMaterial({ color: new THREE.Color(bgLight ? '#f4f2ee' : '#d8d5ce'), toneMapped: false })
          : new THREE.MeshStandardMaterial({ color: '#0c0c0d', roughness: 0.85, metalness: 0 })
      const bed = new THREE.Mesh(new THREE.PlaneGeometry(2 * F, sh * 0.985), bedMat)
      bed.position.z = -0.025
      group.add(bed)
    }
    if (loop) {
      for (const sx of [-1, 1]) {
        const roller = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.94, R * 0.94, sh + 0.03, 40), darkMetal)
        roller.position.set(sx * F, 0, -R)
        group.add(roller)
        for (const sy of [-1, 1]) {
          const flange = new THREE.Mesh(new THREE.CylinderGeometry(R * 1.12, R * 1.12, 0.012, 40), chrome)
          flange.position.set(sx * F, sy * (sh / 2 + 0.02), -R)
          group.add(flange)
          const hub = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.28, R * 0.28, 0.034, 24), chrome)
          hub.position.set(sx * F, sy * (sh / 2 + 0.042), -R)
          group.add(hub)
        }
      }
      // 两边的机架横梁（连着两个滚轴）
      for (const sy of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(2 * F, 0.014, R * 0.55), darkMetal)
        rail.position.set(0, sy * (sh / 2 + 0.034), -R)
        group.add(rail)
      }
    }
    // 片门：box 一圈亮色框 + 上下一对小三角 / line 一道和取景框同色的细框 / none 不标
    const avail = pitch - sh * st.gap
    const iwU = sideways ? Math.min(avail, imgAcross / st.ratio) : avail
    const ihU = sideways ? imgAcross : Math.min(imgAcross, avail / st.ratio)
    const gate = new THREE.Group()
    if (gateKind !== 'none') {
      const thin = gateKind === 'line'
      const gateMat = thin ? new THREE.MeshBasicMaterial({ color: new THREE.Color(frameCol), toneMapped: false, transparent: true, opacity: 0.95, depthWrite: false }) : accentMat
      const pad = sh * (thin ? 0.022 : 0.035)
      const lw = sh * (thin ? 0.014 : 0.026)
      const gx = iwU / 2 + pad
      const gy = ihU / 2 + pad
      const ringShape = K.roundRectShape(-gx - lw, -gy - lw, gx + lw, gy + lw, sh * (thin ? 0.02 : 0.05))
      ringShape.holes.push(K.roundRectHole(-gx, -gy, gx, gy, sh * (thin ? 0.01 : 0.035)))
      const ring = new THREE.Mesh(new THREE.ShapeGeometry(ringShape, 6), gateMat)
      ring.renderOrder = 5
      gate.add(ring)
      const ts = sh * 0.075
      for (const sy of thin ? [] : [-1, 1]) {
        const tri = new THREE.Shape()
        tri.moveTo(-ts * 0.62, 0)
        tri.lineTo(ts * 0.62, 0)
        tri.lineTo(0, -ts * sy)
        tri.lineTo(-ts * 0.62, 0)
        const mark = new THREE.Mesh(new THREE.ShapeGeometry(tri), accentMat)
        mark.position.set(0, sy * (sh / 2 + ts * 1.2 + (loop ? 0.05 : 0.012)), 0.002)
        mark.renderOrder = 5
        gate.add(mark)
      }
    }
    gate.position.z = 0.004
    group.add(gate)
    // 压在画面上的软影子（斜着的传送带不放：影子会跟着斜；二维款不要影子）
    if (belt !== 'tilt' && !flat) {
      const ext = loop ? 2 * F + 2.4 * R : 2 * F
      const shMat = new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: soft, transparent: true, opacity: cfg.lightbox ? 0.32 : 0.5, depthWrite: false, toneMapped: false })
      const shadow = new THREE.Mesh(new THREE.PlaneGeometry((ext / SOFT_IN) * 0.97, (sh * 1.1) / SOFT_IN), shMat)
      shadow.position.set(0, f.vertical ? 0 : -0.035, (0.004 - zc) / kz)
      shadow.renderOrder = 2
      group.add(shadow)
    }
    scene.add(group)
    const dist = (f.vertical ? across : across) + 0.55 + (f.angle ? 0.6 : 0)
    films.push({ tex, blurTex: blurTexF, mat: filmMat, nL, group, base, exit: f.exit, dist, gate })
  }

  // ── 交接层：最后几帧是素材原样整屏 ──
  const lastMedia = media[(marks.length ? marks[marks.length - 1].media : 0) % M]
  const hH = 2 * Math.tan((fov * Math.PI) / 360)
  const hand = K.fullscreenPlane(hH * A, hH, K.mediaTex(lastMedia, A))
  hand.position.set(0, 0, -1)
  hand.material.depthTest = false
  camera.add(hand)

  const coverOf = (m, aspect, z) => {
    const c = K.coverVec(m.aspect, aspect, m.focus)
    const sx = c.x / z
    const sy = c.y / z
    c.z += (c.x - sx) / 2
    c.w += (c.y - sy) / 2
    c.x = sx
    c.y = sy
    return c
  }

  let lastHudKey = ''
  function update(t) {
    const fillE = full ? K.easeInOut(K.seg(t, outro.at, outro.at + oDur * 0.85)) : 0
    const settle = full ? K.seg(t, outro.at, outro.at + oDur * 0.7) : 0

    // 镜头：开场离远一点慢慢推到位，带一点点手持（二维款不晃、推得更轻）；铺满时回到正中（和交接层对齐）
    const push = K.lerp(flat ? 1.02 : 1.035, 1, K.easeOut(K.seg(t, 0, run.end)))
    const amp = flat ? 0 : 1 - settle
    const nx = K.noise1(t * 0.55, seed) * 0.006 * amp
    const ny = K.noise1(t * 0.5, seed + 4) * 0.005 * amp
    camera.position.set(nx, ny, D * push)
    camera.lookAt(nx * 0.5, ny * 0.5, 0)
    camera.updateMatrixWorld()

    // 取景器窗：窗式版式铺满时长到整屏；整屏版式多盖一点（镜头离远 / 手持时不露边），结尾收回正好一屏
    const over = L.inset ? 1 : push * (1 + 0.012 * (1 - settle))
    const x0 = K.lerp(vf0.x0, -A, fillE) * over
    const x1 = K.lerp(vf0.x1, A, fillE) * over
    const y0 = K.lerp(vf0.y0, -1, fillE) * over
    const y1 = K.lerp(vf0.y1, 1, fillE) * over
    const cw = x1 - x0
    const chh = y1 - y0
    const ccx = (x0 + x1) / 2
    const ccy = (y0 + y1) / 2
    screen.position.set(ccx, ccy, 0)
    screen.scale.set(cw, chh, 1)
    U.uSize.value.set(cw, chh)
    U.uRad.value = radius0 * (1 - fillE)
    U.uBorder.value = border0 * (1 - fillE)
    U.uInner.value = inner0 * (1 - fillE)
    U.uGradeK.value = 1 - fillE
    hud.position.set(ccx, ccy, 0.001)
    hud.scale.set(cw, chh, 1)
    const hudOp = full ? 1 - K.seg(t, outro.at, outro.at + oDur * 0.45) : 1
    hudMat.opacity = hudOp
    hud.visible = hudOp > 0.002
    if (frameMesh) {
      // 框跟着画面一起长，开始铺满就淡掉
      frameMesh.position.set(ccx, ccy, 0.0008)
      frameMesh.scale.set(cw + 2 * FRAME_PAD, chh + 2 * FRAME_PAD, 1)
      frameMesh.material.opacity = full ? 1 - K.seg(t, outro.at, outro.at + oDur * 0.35) : 1
      frameMesh.visible = frameMesh.material.opacity > 0.002
    }
    if (vfShadow) {
      vfShadow.position.set(ccx, ccy - 0.03, -0.02)
      vfShadow.scale.set(cw / SOFT_IN, chh / SOFT_IN, 1)
      vfShadow.material.opacity = (bgKind === 'light' ? 0.32 : 0.6) * (1 - fillE)
    }

    // 胶片：走片 + 结尾退出画面 + 换画面那一下片门亮框跳一下
    const fp = filmPos(t)
    const ex = full ? K.easeIn(K.seg(t, outro.at, outro.at + oDur * 0.62)) : 0
    let pulse = 0
    for (const m of marks) {
      const u = t - m.at
      if (u > 0 && u < 0.4) pulse = Math.max(pulse, 1 - K.smooth(u / 0.4))
    }
    for (const fl of films) {
      const shift = fp + 0.5
      fl.tex.offset.x = shift / fl.nL
      if (fl.blurTex) {
        fl.blurTex.offset.x = shift / fl.nL
        const moving = t > run.at + 0.15 && t < run.end
        const want = moving ? fl.blurTex : fl.tex
        if (fl.mat.map !== want) {
          fl.mat.map = want
          fl.mat.emissiveMap = want
          fl.mat.needsUpdate = true
        }
      }
      fl.group.position.set(fl.base.x + fl.exit[0] * fl.dist * ex, fl.base.y + fl.exit[1] * fl.dist * ex, fl.base.z)
      fl.group.visible = ex < 0.999
      fl.gate.scale.setScalar(1 + 0.07 * pulse)
    }

    // 取景器现在放哪张、是不是在换（和胶片同一套 marks）
    let cur = 0
    let from = 0
    let k = 1
    let switching = false
    let shotAt = 0.15
    let prevAt = 0.15
    let initial = true
    for (let i = 0; i < marks.length; i += 1) {
      const m = marks[i]
      const a = m.at - swDur / 2
      const b = m.at + swDur / 2
      if (t >= b) {
        cur = m.media
        prevAt = shotAt
        shotAt = m.at
        initial = false
      } else if (t >= a) {
        from = i > 0 ? marks[i - 1].media : 0
        cur = m.media
        k = (t - a) / (b - a)
        switching = true
        prevAt = shotAt
        shotAt = m.at
        initial = false
        break
      } else break
    }
    const aspectNow = cw / chh
    // 每一张慢慢推近一点；铺满时回到原样（和交接层一致）
    const zoomOf = (start) => K.lerp(1 + ZOOM * K.smooth(K.clamp01((t - start) / Math.max(0.6, slot * 1.6))), 1, fillE)
    const mA = media[(switching ? from : cur) % M]
    const mB = media[cur % M]
    U.tA.value = mA.tex
    U.cA.value.copy(coverOf(mA, aspectNow, zoomOf(switching ? prevAt : shotAt)))
    U.tB.value = mB.tex
    U.cB.value.copy(coverOf(mB, aspectNow, zoomOf(shotAt)))
    U.uK.value = switching ? k : 0
    U.uMode.value = switching ? swMode : 0

    // 对焦：每换一张先虚后实（换之前那半段慢慢虚下去），合焦那一下对焦框变色
    let blur = 0
    let lock = 1
    if (afOn) {
      const u = t - shotAt
      if (u >= 0) blur = 1 - K.smooth(K.seg(u, 0.03, 0.36))
      else blur = initial ? 1 : K.smooth(K.seg(u, -swDur * 0.5, 0))
      lock = u < 0 ? 0 : K.seg(u, 0.3, 0.38)
    }
    U.uBlur.value = blur * (1 - fillE)

    if (bgA && blurTex) {
      bgA.material.map = blurTex[mA.i % blurTex.length]
      bgB.material.map = blurTex[mB.i % blurTex.length]
      bgB.material.opacity = switching ? K.smooth(k) : 0
      bgB.visible = switching
    }

    hand.material.opacity = full ? K.seg(t, outro.end - 0.2, outro.end) : 0
    hand.visible = hand.material.opacity > 0.001

    let count = 0
    for (const m of marks) if (t >= m.at) count += 1
    const lockQ = lock >= 1 ? 2 : lock > 0 ? 1 : 0
    const hudKey = animatedHud ? `${Math.floor(t * 25)}|${count}|${lockQ}` : `${count}|${lockQ}`
    if (hud.visible && hudKey !== lastHudKey) {
      drawFinderHud(hudG, hudW, hudH, vfKind, t, { frame: count + 1, af: afOn ? lock : 1 })
      hudTex.needsUpdate = true
      lastHudKey = hudKey
    }

    const end = full ? K.seg(t, outro.end - 0.25, outro.end) : 0
    const flash = switching && swMode === 6 ? 0.26 * (1 - Math.abs(k - 0.5) * 2) : 0
    const dusty = String(cfg.stock) === 'sepia' || String(cfg.stock) === 'super8' || vfKind === 'vintage' || vfKind === 'super8'
    return { vignette: (flat ? 0.1 : 0.3) * (1 - end), grain: (dusty ? 0.045 : flat ? 0.008 : 0.02) * (1 - end), flash }
  }
  return { scene, camera, update }
}
