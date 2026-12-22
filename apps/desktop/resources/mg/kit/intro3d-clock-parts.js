/**
 * intro3d-clock-parts.js —— 时钟剪辑（intro3d-clock.js）的零件：
 * 真三维挂钟（车出来的表圈、程序画的表盘、挤出来的时分秒针、表镜反光、秒针拖影）、素材面（扇形 / 圆 / 圆角矩形，按任意矩形 cover 裁切）、
 * 外环图片卡（圆角 + 阴影；白边 / 拍立得 / 黑框 / 木框 / 金框）、老式拨号转轮（带孔的转轮、底盘、止挡、中间的纸片）、背景。
 *
 * 坐标：钟面在 xy 平面上，朝 +z（镜头从 +z 往下看），表盘半径 = 1。钟面角度 a：12 点 = 0，顺时针为正；数学角 = π/2 − a。
 * 全部确定性（不碰 Math.random / Date）。
 */
import * as THREE from 'three'
import * as K from './intro3d-kit.js'

/** 钟的尺寸：表盘半径 RF、表圈外径 RB、表盘高度 ZF、表圈顶 ZT、秒针针尖 TIP（扇形外弧 = 针尖画出的圆）、分钟刻度圈 */
export const GEO = { RF: 1, RB: 1.12, ZF: 0.12, ZT: 0.205, TIP: 0.915 }
/** 素材面：一小半受光（指针的影子能落上去）、大半自发光（颜色接近原片，铺满整屏交接时不跳） */
export const MEDIA_LIT = 0.3
export const MEDIA_EMI = 0.8

export const clockXY = (a, r) => [Math.sin(a) * r, Math.cos(a) * r]

// ── 钟的样子 ───────────────────────────────────────────────────────

export const LOOKS = {
  classic: { face: '#f2efe7', ink: '#1b1b1b', sub: '#7a7770', sec: '#cf2b25', hand: '#151515', handMetal: 0.3, bezel: 'chrome', marks: 'arabic', hands: 'classic', glare: 0.11, label: 'QUARTZ' },
  station: { face: '#f7f7f4', ink: '#111111', sub: '#777', sec: '#d71f1f', hand: '#111111', handMetal: 0.1, bezel: 'black', marks: 'bars', hands: 'station', glare: 0.09 },
  noir: { face: '#141417', ink: '#e6d3a6', sub: '#8d7b55', sec: '#e2ad4b', hand: '#d8b46e', handMetal: 1, bezel: 'gunmetal', marks: 'bars-thin', hands: 'sword', glare: 0.13, dark: true },
  vintage: { face: '#e8d9b4', ink: '#2b1d10', sub: '#6a5236', sec: '#7c1c12', hand: '#23324f', handMetal: 0.8, bezel: 'brass', marks: 'roman', hands: 'spade', glare: 0.1, aged: true, label: 'MDCCCXCVII', serif: true },
  wood: { face: '#efe7d8', ink: '#3a2a1b', sub: '#8a7560', sec: '#c6402e', hand: '#3a2a1b', handMetal: 0.1, bezel: 'wood', marks: 'dots', hands: 'baton', glare: 0.07 },
  minimal: { face: '#e7e7e3', ink: '#262626', sub: '#8a8a86', sec: '#f0a01a', hand: '#1f1f1f', handMetal: 0.1, bezel: 'aluminum', marks: 'ticks', hands: 'baton', glare: 0.08 },
  neon: { face: '#0a0d1c', ink: '#79f3ff', sub: '#3b8fa8', sec: '#ff3ddc', hand: '#e9f7ff', handMetal: 0, bezel: 'black', marks: 'bars', hands: 'baton', glare: 0.1, dark: true, glow: true },
  marble: { face: 'marble', ink: '#b08a3c', sub: '#9c8a68', sec: '#b8913f', hand: '#c29a46', handMetal: 1, bezel: 'gold', marks: 'roman', hands: 'sword', glare: 0.11, serif: true },
  kitchen: { face: '#fbf8f1', ink: '#1d1d1d', sub: '#888', sec: '#d6332b', hand: '#1d1d1d', handMetal: 0.1, bezel: 'plastic:#c22d27', marks: 'arabic', hands: 'classic', glare: 0.1 },
  pastel: { face: '#fdf5ee', ink: '#3d4a5c', sub: '#9aa3ae', sec: '#ff7387', hand: '#3d4a5c', handMetal: 0.1, bezel: 'plastic:#94d3c0', marks: 'dots', hands: 'baton', glare: 0.08 }
}
export const lookOf = (key) => LOOKS[key] || LOOKS.classic

/** 背景：cfg.bg → intro3d-kit.js 的材质名（#rrggbb = 这个颜色的绒布） */
// dark 用接近黑的绒布（velvet 的绒光在主光下会发灰）
const BG_SURF = { paper: 'white', cream: 'cream', linen: 'linen', concrete: 'slate', walnut: 'walnut', wood: 'wood', marble: 'marble', dark: '#0b0b0d' }
export function backdrop(key, seed) {
  const k = /^#[0-9a-f]{6}$/i.test(String(key)) ? String(key).toLowerCase() : BG_SURF[key] || 'white'
  const S = 70
  const mat = K.surfaceMaterial(k, (seed % 89) + 3, { uvScale: S })
  if (key === 'dark') {
    // 黑绒布：绒光（sheen）和镜面反射（主光 + 环境）会把它照成灰的，都压掉
    mat.sheen = 0.04
    mat.specularIntensity = 0.1
  }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(S, S), mat)
  mesh.receiveShadow = true
  return mesh
}
/** 背景是不是暗的（暗背景上把灯稍微提一点） */
export const darkBg = (key) => key === 'dark' || key === 'walnut' || (/^#[0-9a-f]{6}$/i.test(String(key)) && lum(String(key)) < 0.25)
function lum(hex) {
  const v = parseInt(hex.slice(1), 16)
  return (0.2126 * ((v >> 16) & 255) + 0.7152 * ((v >> 8) & 255) + 0.0722 * (v & 255)) / 255
}

// ── 素材材质 ───────────────────────────────────────────────────────

/**
 * 素材面材质（Lambert：没有高光；map + emissiveMap 都是素材那张贴图，视频每帧只传一次）。
 * UV 不用几何体自带的：顶点着色器里按 uUv（局部 xy → 0..1 的矩形坐标，可以带旋转）再按 uCover（vec4：scale.xy, offset.xy）裁切 ——
 * 扇形 / 圆 / 圆角矩形都能把素材按任意一块矩形 cover 进去。
 * sector:true 时片元着色器按角度裁：从 uStart（数学角）往 uDir 方向（-1 顺时针）展开 uSpan，只露出 uReveal 那么多；uR = 内外半径；
 * uFeather > 0 时露出的那条边是虚的（要透明）。
 */
export function mediaMat(m, o = {}) {
  const lit = o.lit ?? MEDIA_LIT
  const emi = o.emi ?? MEDIA_EMI
  const mat = new THREE.MeshLambertMaterial({ map: m.tex, emissiveMap: m.tex, color: new THREE.Color(lit, lit, lit), emissive: new THREE.Color(emi, emi, emi) })
  const u = {
    uCover: { value: new THREE.Vector4(1, 1, 0, 0) },
    uUv: { value: new THREE.Matrix3() },
    uStart: { value: Math.PI / 2 },
    uDir: { value: -1 },
    uSpan: { value: 7 },
    uReveal: { value: 7 },
    uFeather: { value: 0 },
    uR: { value: new THREE.Vector2(0, 100) }
  }
  const sector = Boolean(o.sector)
  if (o.transparent || o.soft) {
    mat.transparent = true
    mat.depthWrite = false
  }
  mat.userData.u = u
  mat.userData.m = m
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u)
    sh.vertexShader =
      'uniform mat3 uUv;\nuniform vec4 uCover;\nvarying vec2 vLoc;\n' +
      sh.vertexShader.replace(
        '#include <uv_vertex>',
        [
          '#include <uv_vertex>',
          'vLoc = position.xy;',
          'vec2 ckUv = (uUv * vec3(position.xy, 1.0)).xy * uCover.xy + uCover.zw;',
          '#ifdef USE_MAP',
          '  vMapUv = ckUv;',
          '#endif',
          '#ifdef USE_EMISSIVEMAP',
          '  vEmissiveMapUv = ckUv;',
          '#endif'
        ].join('\n')
      )
    if (sector) {
      sh.fragmentShader =
        'uniform float uStart, uDir, uSpan, uReveal, uFeather;\nuniform vec2 uR;\nvarying vec2 vLoc;\n' +
        sh.fragmentShader
          .replace(
            'void main() {',
            [
              'void main() {',
              '  float ckR = length(vLoc);',
              '  if (uReveal <= 0.00001 || ckR < uR.x || ckR > uR.y) discard;',
              '  float ckRel = mod(uDir * (atan(vLoc.y, vLoc.x) - uStart), 6.2831853);',
              '  if (ckRel > 6.2811853) ckRel = 0.0;',
              '  if (ckRel > uSpan) discard;',
              '  float ckA = 1.0;',
              '  if (uFeather > 0.0) { ckA = 1.0 - smoothstep(uReveal - uFeather, uReveal, ckRel); if (ckA <= 0.001) discard; }',
              '  else if (ckRel > uReveal) discard;'
            ].join('\n')
          )
          .replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.a *= ckA;')
    }
  }
  mat.customProgramCacheKey = () => (sector ? 'ck-media-sector' : 'ck-media-rect')
  return mat
}

/**
 * 素材按一块矩形 cover 进去：矩形中心 (cx, cy)、宽 w 高 h（局部坐标），矩形的「上」朝 up（数学角，默认 π/2 = +y），
 * scale = 网格被整体放大了几倍（铺满时网格放大、画面不动）。
 */
export function fitRect(mat, cx, cy, w, h, up = Math.PI / 2, scale = 1, m = mat.userData.m) {
  const ey = [Math.cos(up), Math.sin(up)]
  const ex = [Math.sin(up), -Math.cos(up)]
  const cX = ex[0] * cx + ex[1] * cy
  const cY = ey[0] * cx + ey[1] * cy
  mat.userData.u.uUv.value.set((ex[0] * scale) / w, (ex[1] * scale) / w, -cX / w + 0.5, (ey[0] * scale) / h, (ey[1] * scale) / h, -cY / h + 0.5, 0, 0, 1)
  mat.userData.u.uCover.value.copy(K.coverVec(m.aspect, w / Math.max(1e-6, h), m.focus))
}
/** 换素材（同一个材质，换贴图不用重新编译；cover 要按新素材的比例重算 → 调用方再 fitRect 一次） */
export function setMedia(mat, m) {
  if (mat.map !== m.tex) {
    mat.map = m.tex
    mat.emissiveMap = m.tex
  }
  mat.userData.m = m
}

/** 圆角矩形平面（UV 0..1 铺满） */
export function roundRectGeo(w, h, r, cy = 0) {
  const geo = new THREE.ShapeGeometry(K.roundRectShape(-w / 2, -h / 2 + cy, w / 2, h / 2 + cy, Math.max(0, Math.min(r, w / 2, h / 2))), 10)
  const pos = geo.attributes.position
  const uv = geo.attributes.uv
  for (let i = 0; i < pos.count; i += 1) uv.setXY(i, pos.getX(i) / w + 0.5, (pos.getY(i) - cy) / h + 0.5)
  uv.needsUpdate = true
  return geo
}

/** 不受光的素材平面（铺满交接用）：克隆贴图按当前宽高比 cover */
export function basicMedia(m, w, h, r) {
  const tex = K.mediaTex(m, w / h)
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false })
  const mesh = new THREE.Mesh(roundRectGeo(w, h, r), mat)
  mesh.renderOrder = 40
  let cur = { w, h, r }
  return {
    mesh,
    mat,
    set(w2, h2, r2) {
      if (Math.abs(w2 - cur.w) > 1e-6 || Math.abs(h2 - cur.h) > 1e-6 || Math.abs(r2 - cur.r) > 1e-6) {
        mesh.geometry.dispose()
        mesh.geometry = roundRectGeo(w2, h2, r2)
        cur = { w: w2, h: h2, r: r2 }
        K.coverTexture(tex, m.aspect, w2 / Math.max(1e-6, h2), m.focus)
      }
    }
  }
}

// ── 贴图：表盘 / 反光 / 拖影 / 软阴影 ───────────────────────────────

const ROMAN = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI']

/**
 * 表盘（2048 方，圆心在正中，半径 = 半边）：底色 / 大理石 / 旧纸，分钟刻度圈，小时标（arabic 阿拉伯数字 / roman 罗马数字 / bars 粗刻度 / bars-thin 细刻度 / dots 圆点 / ticks 只有长刻度 / none），
 * dotsAt = 额外的小时圆点（钟面角度，数字换图那组：没放图的位置），transparent = 只画刻度（压在素材上面那层）。
 */
export function paintFace(look, o = {}) {
  const S = 2048
  const c = K.mkCanvas(S, S)
  const g = K.ctx2d(c)
  const C = S / 2
  const R = S / 2
  const ink = o.ink || look.ink
  const marks = o.marks ?? look.marks
  if (!o.transparent) {
    if (look.face === 'marble') {
      const surf = K.makeSurface('marble', 7)
      const pat = g.createPattern(surf.col, 'repeat')
      g.save()
      g.scale(2.2, 2.2)
      g.fillStyle = pat
      g.fillRect(0, 0, S, S)
      g.restore()
      g.fillStyle = 'rgba(255,252,246,0.35)'
      g.fillRect(0, 0, S, S)
    } else {
      g.fillStyle = look.face
      g.fillRect(0, 0, S, S)
    }
    if (look.aged) {
      const ag = g.createRadialGradient(C, C, R * 0.2, C, C, R)
      ag.addColorStop(0, 'rgba(255,248,226,0.25)')
      ag.addColorStop(0.75, 'rgba(160,120,60,0.06)')
      ag.addColorStop(1, 'rgba(110,70,30,0.32)')
      g.fillStyle = ag
      g.fillRect(0, 0, S, S)
      const rnd = K.rng(41)
      for (let i = 0; i < 900; i += 1) {
        g.fillStyle = `rgba(110,80,40,${0.03 + rnd() * 0.06})`
        const r0 = 2 + rnd() * 9
        g.beginPath()
        g.arc(rnd() * S, rnd() * S, r0, 0, K.TAU)
        g.fill()
      }
    }
    const rg = g.createRadialGradient(C * 0.92, C * 0.82, R * 0.05, C, C, R)
    rg.addColorStop(0, look.dark ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.12)')
    rg.addColorStop(0.72, 'rgba(0,0,0,0)')
    rg.addColorStop(1, look.dark ? 'rgba(0,0,0,0.3)' : 'rgba(0,0,0,0.13)')
    g.fillStyle = rg
    g.fillRect(0, 0, S, S)
  }
  g.lineCap = 'butt'
  if (look.glow) {
    g.shadowColor = ink
    g.shadowBlur = 26
  }
  if (o.transparent) {
    g.shadowColor = 'rgba(0,0,0,0.65)'
    g.shadowBlur = 14
  }
  const P = (a, r) => [C + Math.sin(a) * r * R, C - Math.cos(a) * r * R]
  const line = (a, r0, r1, w, col) => {
    const [x0, y0] = P(a, r0)
    const [x1, y1] = P(a, r1)
    g.strokeStyle = col
    g.lineWidth = w
    g.beginPath()
    g.moveTo(x0, y0)
    g.lineTo(x1, y1)
    g.stroke()
  }
  // 分钟刻度圈（针尖外面那一圈）
  if (o.track !== false) {
    for (let i = 0; i < 60; i += 1) {
      const a = (i * Math.PI) / 30
      const five = i % 5 === 0
      line(a, five ? 0.928 : 0.946, 0.982, five ? 9 : 4, ink)
    }
  }
  const hourA = (h) => (h * Math.PI) / 6
  if (marks === 'arabic') {
    const px = R * 0.165
    g.fillStyle = ink
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = K.fontCss('sans', px, 800)
    for (let h = 0; h < 12; h += 1) {
      const [x, y] = P(hourA(h), 0.77)
      g.fillText(String(h === 0 ? 12 : h), x, y + px * 0.04)
    }
  } else if (marks === 'roman') {
    const px = R * 0.125
    g.fillStyle = ink
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = K.fontCss('serif', px, 700)
    for (let h = 0; h < 12; h += 1) {
      const a = hourA(h)
      const [x, y] = P(a, 0.79)
      g.save()
      g.translate(x, y)
      g.rotate(a)
      g.fillText(ROMAN[h], 0, 0)
      g.restore()
    }
  } else if (marks === 'bars' || marks === 'bars-thin') {
    const thin = marks === 'bars-thin'
    for (let h = 0; h < 12; h += 1) {
      const a = hourA(h)
      const w = thin ? (h % 3 === 0 ? 26 : 16) : h % 3 === 0 ? 62 : 44
      if (!thin && h === 0) {
        line(a - 0.035, 0.69, 0.9, 40, ink)
        line(a + 0.035, 0.69, 0.9, 40, ink)
      } else line(a, thin ? 0.76 : 0.7, 0.9, w, ink)
    }
  } else if (marks === 'dots') {
    g.fillStyle = ink
    for (let h = 0; h < 12; h += 1) {
      const [x, y] = P(hourA(h), 0.84)
      g.beginPath()
      g.arc(x, y, h % 3 === 0 ? R * 0.042 : R * 0.026, 0, K.TAU)
      g.fill()
    }
  } else if (marks === 'ticks') {
    for (let h = 0; h < 12; h += 1) line(hourA(h), h % 3 === 0 ? 0.74 : 0.8, 0.9, h % 3 === 0 ? 20 : 12, ink)
  }
  if (Array.isArray(o.dotsAt)) {
    g.fillStyle = ink
    for (const a of o.dotsAt) {
      const [x, y] = P(a, o.dotsR || 0.66)
      g.beginPath()
      g.arc(x, y, R * 0.02, 0, K.TAU)
      g.fill()
    }
  }
  g.shadowBlur = 0
  if (!o.transparent && o.label !== false && look.label && marks !== 'none') {
    g.fillStyle = look.sub
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = K.fontCss(look.serif ? 'serif' : 'sans', R * 0.052, 600)
    if ('letterSpacing' in g) g.letterSpacing = `${Math.round(R * 0.018)}px`
    g.fillText(look.label, C, C + R * 0.36)
  }
  return c
}

let glareCanvas = null
/** 表镜上的反光：斜着一道宽的、一道细的 */
function glare() {
  if (glareCanvas) return glareCanvas
  const S = 512
  const c = K.mkCanvas(S, S)
  const g = c.getContext('2d')
  g.save()
  g.beginPath()
  g.arc(S / 2, S / 2, S / 2, 0, K.TAU)
  g.clip()
  g.translate(S / 2, S / 2)
  g.rotate(-0.62)
  const band = (y, w, a) => {
    const lg = g.createLinearGradient(0, y - w, 0, y + w)
    lg.addColorStop(0, 'rgba(255,255,255,0)')
    lg.addColorStop(0.5, `rgba(255,255,255,${a})`)
    lg.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = lg
    g.fillRect(-S, y - w, S * 2, w * 2)
  }
  band(-S * 0.24, S * 0.16, 0.9)
  band(-S * 0.02, S * 0.035, 0.55)
  g.restore()
  const rg = g.createRadialGradient(S / 2, S / 2, S * 0.3, S / 2, S / 2, S / 2)
  rg.addColorStop(0, 'rgba(0,0,0,0)')
  rg.addColorStop(1, 'rgba(255,255,255,0.35)')
  g.globalCompositeOperation = 'lighter'
  g.fillStyle = rg
  g.beginPath()
  g.arc(S / 2, S / 2, S / 2, 0, K.TAU)
  g.fill()
  glareCanvas = c
  return c
}

let trailCanvas = null
/** 秒针拖影：针朝 12 点，往逆时针那边拖一个渐隐的扇形（越靠外越亮） */
function trail() {
  if (trailCanvas) return trailCanvas
  const S = 1024
  const c = K.mkCanvas(S, S)
  const g = c.getContext('2d')
  const span = 0.75
  if (typeof g.createConicGradient === 'function') {
    const cg = g.createConicGradient(-Math.PI / 2 - span, S / 2, S / 2)
    const f = span / K.TAU
    cg.addColorStop(0, 'rgba(255,255,255,0)')
    cg.addColorStop(f * 0.55, 'rgba(255,255,255,0.18)')
    cg.addColorStop(f * 0.995, 'rgba(255,255,255,0.75)')
    cg.addColorStop(f, 'rgba(255,255,255,0)')
    cg.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = cg
    g.beginPath()
    g.arc(S / 2, S / 2, S / 2, 0, K.TAU)
    g.fill()
  }
  g.globalCompositeOperation = 'destination-in'
  const rg = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2)
  rg.addColorStop(0, 'rgba(0,0,0,0)')
  rg.addColorStop(0.25, 'rgba(0,0,0,0.15)')
  rg.addColorStop(0.97, 'rgba(0,0,0,1)')
  rg.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = rg
  g.fillRect(0, 0, S, S)
  trailCanvas = c
  return c
}

let softCanvas = null
/** 卡片底下的软阴影（贴在背景上） */
function softShadowTex() {
  if (softCanvas) return softCanvas
  const S = 256
  const c = K.mkCanvas(S, S)
  const g = c.getContext('2d')
  g.filter = 'blur(16px)'
  g.fillStyle = '#000'
  g.beginPath()
  K.roundRect(g, 44, 44, S - 44, S - 44, 18)
  g.fill()
  softCanvas = c
  return c
}
const softShadowTexCache = new Map()
export function softShadow(w, h, opacity = 0.32) {
  let tex = softShadowTexCache.get('s')
  if (!tex) {
    tex = K.canvasTex(softShadowTex(), { mip: false })
    softShadowTexCache.set('s', tex)
  }
  const mat = new THREE.MeshBasicMaterial({ map: tex, color: 0x000000, transparent: true, opacity, depthWrite: false })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat)
  mesh.scale.set(w * 1.42, h * 1.42, 1)
  mesh.renderOrder = -1
  return mesh
}

// ── 材质 ───────────────────────────────────────────────────────────

function metalOrPlastic(key, seed, uvScale = 1) {
  const k = String(key || 'chrome')
  if (k.startsWith('plastic:')) return new THREE.MeshPhysicalMaterial({ color: new THREE.Color(k.slice(8)), roughness: 0.32, metalness: 0, clearcoat: 0.7, clearcoatRoughness: 0.2 })
  if (k === 'wood') return K.surfaceMaterial('walnut', (seed % 37) + 2, { uvScale })
  if (k === 'aluminum') {
    const m = K.surfaceMaterial('aluminum', 4, { uvScale })
    m.roughness = 0.55
    return m
  }
  if (k === 'black') return new THREE.MeshPhysicalMaterial({ color: new THREE.Color('#121214'), roughness: 0.28, metalness: 0.2, clearcoat: 0.9, clearcoatRoughness: 0.12 })
  return K.trimMaterial(k)
}

// ── 指针 ───────────────────────────────────────────────────────────

function poly(pts) {
  const s = new THREE.Shape()
  s.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length; i += 1) s.lineTo(pts[i][0], pts[i][1])
  s.closePath()
  return s
}
function disc(x, y, r) {
  const s = new THREE.Shape()
  s.absarc(x, y, r, 0, K.TAU, false)
  return s
}
/** 一根针的形状（朝 +y，转轴在原点）：kind = classic / station / sword / baton / spade；part = hour / minute */
function handShapes(kind, part, L) {
  const tail = part === 'hour' ? L * 0.2 : L * 0.18
  if (kind === 'station') {
    const w = part === 'hour' ? 0.082 : 0.062
    return [poly([[-w / 2, -tail], [w / 2, -tail], [w / 2 * 0.86, L], [-w / 2 * 0.86, L]])]
  }
  if (kind === 'baton') {
    const w = part === 'hour' ? 0.05 : 0.036
    return [K.roundRectShape(-w / 2, -tail * 0.6, w / 2, L, w / 2)]
  }
  if (kind === 'sword') {
    const w = part === 'hour' ? 0.05 : 0.036
    return [poly([[0, -tail * 0.7], [w * 0.55, -tail * 0.2], [w, L * 0.2], [w * 0.62, L * 0.82], [0, L], [-w * 0.62, L * 0.82], [-w, L * 0.2], [-w * 0.55, -tail * 0.2]])]
  }
  const w = part === 'hour' ? 0.058 : 0.044
  const base = [[-w * 0.5, -tail], [w * 0.5, -tail], [w * 0.62, 0], [w * 0.42, L * 0.86], [0, L], [-w * 0.42, L * 0.86], [-w * 0.62, 0]]
  if (kind === 'spade') {
    const sp = part === 'hour' ? 0.06 : 0.045
    return [poly([[-w * 0.3, -tail], [w * 0.3, -tail], [w * 0.3, L * 0.7], [-w * 0.3, L * 0.7]]), poly([[0, L * 0.68 - sp], [sp, L * 0.76], [0, L], [-sp, L * 0.76]]), disc(0, L * 0.6, sp * 0.62)]
  }
  return [poly(base)]
}
function secondShapes(kind, L, o = {}) {
  const w = 0.013
  if (o.double) return [K.roundRectShape(-w / 2, -L, w / 2, L, w / 2), disc(0, 0, 0.034)]
  const tail = L * 0.24
  const out = [K.roundRectShape(-w / 2, -tail, w / 2, L, w / 2)]
  if (kind === 'station') out.push(disc(0, L * 0.68, 0.062))
  else if (kind === 'classic' || kind === 'spade') out.push(disc(0, -tail * 0.72, 0.036))
  else out.push(K.roundRectShape(-w * 1.6, -tail, w * 1.6, -tail * 0.25, w))
  return out
}
function handMesh(shapes, mat, depth) {
  const geo = new THREE.ExtrudeGeometry(shapes, { depth, bevelEnabled: false, curveSegments: 24 })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.castShadow = true
  return mesh
}

// ── 挂钟 ───────────────────────────────────────────────────────────

/**
 * 表圈的车削轮廓：从外沿底下往上、翻过圆角顶面、再顺着内壁落到表盘边上
 * （LatheGeometry 的法线 = 轮廓走向转 -90°，这个走向法线才朝外 / 朝上 / 朝里）。
 */
function bezelProfile(look) {
  const { RF, RB, ZF, ZT } = GEO
  const wood = look.bezel === 'wood'
  const pts = []
  const P = (r, z) => pts.push(new THREE.Vector2(r, z))
  P(RB - 0.03, 0)
  P(RB - 0.008, 0.006)
  P(RB, 0.03)
  const ro = wood ? 0.022 : 0.05
  P(RB, ZT - ro)
  for (let i = 1; i <= 10; i += 1) {
    const a = (i / 10) * (Math.PI / 2)
    P(RB - ro + Math.cos(a) * ro, ZT - ro + Math.sin(a) * ro)
  }
  const ri = 0.018
  const innerTop = RF + 0.006 + ri
  P(innerTop, ZT)
  for (let i = 1; i <= 6; i += 1) {
    const a = Math.PI / 2 + (i / 6) * (Math.PI / 2)
    P(innerTop + Math.cos(a) * ri, ZT - ri + Math.sin(a) * ri)
  }
  P(RF + 0.004, ZF + 0.004)
  P(RF - 0.004, ZF - 0.01)
  return pts
}

/**
 * 一只挂钟：表圈、表盘、时分秒针（各自一个组，转轴在圆心）、中心轴帽、表镜反光、秒针拖影。
 * o.marks：小时标（覆盖样子里的），o.dotsAt：额外的小时圆点，o.tip / o.minLen / o.hourLen：针长，o.hands：'all' | 'second'，o.double：两头针尖的秒针，
 * o.fade：指针材质做成可以淡出的（表盘换画结尾）。
 */
export function makeClock(J, look, o = {}) {
  const { RF, ZF, ZT, TIP } = GEO
  const group = new THREE.Group()
  const bezelGeo = new THREE.LatheGeometry(bezelProfile(look), 180)
  bezelGeo.rotateX(Math.PI / 2)
  const bezel = new THREE.Mesh(bezelGeo, metalOrPlastic(look.bezel, J.seed, 1))
  bezel.castShadow = true
  bezel.receiveShadow = true
  group.add(bezel)
  // 表盘底下垫一块，挡住背景（表圈和表盘之间不漏光）
  const back = new THREE.Mesh(new THREE.CircleGeometry(GEO.RB - 0.02, 96), new THREE.MeshStandardMaterial({ color: '#222', roughness: 1 }))
  back.position.z = 0.004
  group.add(back)

  const faceCanvas = paintFace(look, { marks: o.marks, dotsAt: o.dotsAt, dotsR: o.dotsR, label: o.label })
  const faceTex = K.canvasTex(faceCanvas)
  const faceMat = new THREE.MeshStandardMaterial({ map: faceTex, roughness: look.dark ? 0.42 : 0.72, metalness: 0, envMapIntensity: look.dark ? 0.9 : 0.55 })
  const face = new THREE.Mesh(new THREE.CircleGeometry(RF, 180), faceMat)
  face.position.z = ZF
  face.receiveShadow = true
  group.add(face)

  const handMat = (col, metal) => {
    const m = look.glow
      ? new THREE.MeshBasicMaterial({ color: new THREE.Color(col), toneMapped: false })
      : new THREE.MeshStandardMaterial({ color: new THREE.Color(col), metalness: metal, roughness: metal > 0.5 ? 0.25 : 0.38, envMapIntensity: 1 })
    if (o.fade) m.transparent = true
    return m
  }
  const mainMat = handMat(look.hand, look.handMetal || 0)
  const secMat = handMat(look.sec, look.hands === 'station' ? 0 : look.handMetal > 0.5 ? 0.9 : 0.1)
  const tip = o.tip ?? TIP
  const minLen = o.minLen ?? 0.8
  const hourLen = o.hourLen ?? 0.52
  const hour = new THREE.Group()
  const minute = new THREE.Group()
  const second = new THREE.Group()
  const showMain = o.hands !== 'second'
  if (showMain) {
    hour.add(handMesh(handShapes(look.hands, 'hour', hourLen), mainMat, 0.007))
    minute.add(handMesh(handShapes(look.hands, 'minute', minLen), mainMat, 0.006))
  }
  second.add(handMesh(secondShapes(look.hands, tip, { double: o.double }), secMat, 0.005))
  hour.position.z = ZF + 0.02
  minute.position.z = ZF + 0.033
  second.position.z = ZF + 0.047
  group.add(hour, minute, second)
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.046, 0.022, 40), mainMat)
  cap.rotation.x = Math.PI / 2
  cap.position.z = ZF + 0.043
  cap.castShadow = true
  const cap2 = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.014, 32), secMat)
  cap2.rotation.x = Math.PI / 2
  cap2.position.z = ZF + 0.058
  group.add(cap, cap2)

  // 秒针拖影（扫得快的时候亮）
  const trailMat = new THREE.MeshBasicMaterial({ map: K.canvasTex(trail(), { mip: false }), color: new THREE.Color(look.glow ? look.sec : look.dark ? '#ffffff' : look.sec), transparent: true, opacity: 0, depthWrite: false, toneMapped: false })
  const trailMesh = new THREE.Mesh(new THREE.CircleGeometry(tip, 96), trailMat)
  trailMesh.position.z = ZF + 0.012
  trailMesh.renderOrder = 4
  group.add(trailMesh)

  // 表镜反光
  const glareMat = new THREE.MeshBasicMaterial({ map: K.canvasTex(glare(), { mip: false }), transparent: true, opacity: look.glare ?? 0.1, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
  const glass = new THREE.Mesh(new THREE.CircleGeometry(RF + 0.012, 96), glareMat)
  glass.position.z = ZT - 0.008
  glass.renderOrder = 6
  group.add(glass)

  return {
    group,
    face,
    faceMat,
    bezel,
    hour,
    minute,
    second,
    cap,
    cap2,
    trail: trailMesh,
    trailMat,
    glass,
    glareMat,
    handMats: [mainMat, secMat],
    /** 钟面角度（弧度，顺时针） */
    setHands(h, m, s) {
      hour.rotation.z = -h
      minute.rotation.z = -m
      second.rotation.z = -s
      trailMesh.rotation.z = -s
    }
  }
}

/**
 * 只画刻度的一层（压在素材上面，白字带阴影）：跟着秒针扫过的角度一起露出来（扫到哪、哪里的刻度换成白字）。
 * 返回 { mesh, setReveal(钟面角度弧度) }。
 */
export function marksOverlay(look) {
  const tex = K.canvasTex(paintFace(look, { transparent: true, ink: '#ffffff', track: false }))
  const u = { uReveal: { value: 0 } }
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false })
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uReveal = u.uReveal
    sh.vertexShader = 'varying vec2 vLoc;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLoc = position.xy;')
    sh.fragmentShader =
      'uniform float uReveal;\nvarying vec2 vLoc;\n' +
      sh.fragmentShader.replace(
        'void main() {',
        'void main() {\n  float ckRel = mod(-(atan(vLoc.y, vLoc.x) - 1.5707963), 6.2831853);\n  if (ckRel > uReveal) discard;'
      )
  }
  mat.customProgramCacheKey = () => 'ck-marks-over'
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(GEO.RF, 128), mat)
  mesh.renderOrder = 3
  return { mesh, setReveal: (a) => (u.uReveal.value = a) }
}

// ── 外环图片卡 ─────────────────────────────────────────────────────

const PAPER = () => new THREE.MeshStandardMaterial({ color: new THREE.Color('#f6f4ee'), roughness: 0.82, metalness: 0 })
function slab(x0, y0, x1, y1, r, depth, mat) {
  const geo = new THREE.ExtrudeGeometry(K.roundRectShape(x0, y0, x1, y1, r), { depth, bevelEnabled: false, curveSegments: 10 })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}
function frameRing(x0, y0, x1, y1, r, ix0, iy0, ix1, iy1, ir, depth, bevel, mat) {
  const shape = K.roundRectShape(x0 + bevel, y0 + bevel, x1 - bevel, y1 - bevel, Math.max(0, r - bevel))
  shape.holes.push(K.roundRectHole(ix0 - bevel, iy0 - bevel, ix1 + bevel, iy1 + bevel, ir + bevel))
  const geo = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.001, depth - bevel * 2), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 10 })
  geo.translate(0, 0, bevel)
  const mesh = new THREE.Mesh(geo, mat)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

/**
 * 一张外环图片卡：素材 w × h（组的原点 = 素材中心），frame 相框。返回 { group, media, mat, w, h, box:{x0,x1,y0,y1}（外框，相对素材中心）, zMedia, r }。
 * 组放在 lift 高度（离背景多高），底下自带一块软阴影（贴回背景上）。
 */
export function makeCard(J, m, w, h, frame, lift = 0.07) {
  const group = new THREE.Group()
  const mn = Math.min(w, h)
  let bS = 0
  let bT = 0
  let bB = 0
  let zMedia = 0.013
  let rMedia = mn * 0.075
  let rOuter = rMedia
  if (frame === 'white') {
    bS = bT = bB = mn * 0.075
    rOuter = mn * 0.045
    rMedia = mn * 0.012
    group.add(slab(-w / 2 - bS, -h / 2 - bB, w / 2 + bS, h / 2 + bT, rOuter, 0.014, PAPER()))
    zMedia = 0.0145
  } else if (frame === 'polaroid') {
    bS = bT = mn * 0.065
    bB = mn * 0.26
    rOuter = mn * 0.018
    rMedia = mn * 0.004
    group.add(slab(-w / 2 - bS, -h / 2 - bB, w / 2 + bS, h / 2 + bT, rOuter, 0.012, PAPER()))
    zMedia = 0.0125
  } else if (frame === 'black' || frame === 'wood' || frame === 'gold') {
    const b = frame === 'black' ? mn * 0.045 : frame === 'wood' ? mn * 0.11 : mn * 0.095
    bS = bT = bB = b
    const depth = frame === 'black' ? 0.03 : 0.055
    const bevel = frame === 'black' ? 0.004 : 0.012
    rOuter = frame === 'black' ? mn * 0.02 : mn * 0.012
    rMedia = 0.002
    const mat =
      frame === 'black'
        ? new THREE.MeshPhysicalMaterial({ color: new THREE.Color('#141414'), roughness: 0.3, metalness: 0.1, clearcoat: 0.8, clearcoatRoughness: 0.15 })
        : frame === 'wood'
          ? K.surfaceMaterial('walnut', (J.seed % 31) + 5, { uvScale: 1 })
          : K.trimMaterial('gold')
    group.add(frameRing(-w / 2 - b, -h / 2 - b, w / 2 + b, h / 2 + b, rOuter, -w / 2, -h / 2, w / 2, h / 2, 0.002, depth, bevel, mat))
    // 衬底（画框里素材后面那块）
    group.add(slab(-w / 2 - b * 0.6, -h / 2 - b * 0.6, w / 2 + b * 0.6, h / 2 + b * 0.6, 0.002, 0.006, new THREE.MeshStandardMaterial({ color: '#1b1b1b', roughness: 0.9 })))
    zMedia = 0.0075
  } else {
    group.add(slab(-w / 2 - 0.003, -h / 2 - 0.003, w / 2 + 0.003, h / 2 + 0.003, rMedia + 0.003, 0.012, new THREE.MeshStandardMaterial({ color: '#202020', roughness: 0.7 })))
  }
  const mat = mediaMat(m)
  const media = new THREE.Mesh(roundRectGeo(w, h, rMedia), mat)
  media.position.z = zMedia
  media.receiveShadow = true
  media.castShadow = true
  fitRect(mat, 0, 0, w, h)
  group.add(media)
  const box = { x0: -w / 2 - bS, x1: w / 2 + bS, y0: -h / 2 - bB, y1: h / 2 + bT }
  const sh = softShadow(box.x1 - box.x0, box.y1 - box.y0, 0.3)
  sh.position.set(0, (box.y0 + box.y1) / 2, -lift + 0.0015)
  group.add(sh)
  group.position.z = lift
  return { group, media, mat, w, h, box, zMedia, r: rMedia, shadow: sh, lift }
}

// ── 拨轮 ───────────────────────────────────────────────────────────

export const WHEELS = {
  black: { wheel: { color: '#0f0f11', rough: 0.2, clear: 1 }, plate: '#efeae0', ink: '#1b1b1b', rim: 'chrome', card: '#f6f1e6', accent: '#b8262b' },
  ivory: { wheel: { color: '#e6dcc6', rough: 0.3, clear: 0.7 }, plate: '#2a2622', ink: '#efe6d2', rim: 'chrome', card: '#fbf7ee', accent: '#8a2a22' },
  chrome: { wheel: 'chrome', plate: '#16161a', ink: '#e8e8ea', rim: 'chrome', card: '#f2efe8', accent: '#1f4f9a' },
  red: { wheel: { color: '#ad211c', rough: 0.24, clear: 1 }, plate: '#f2ede4', ink: '#2a1a18', rim: 'chrome', card: '#fbf6ec', accent: '#ad211c' },
  brass: { wheel: 'brass', plate: '#1d1a16', ink: '#d9bf86', rim: 'brass', card: '#f1e6cc', accent: '#6b4a1f' },
  // 透明：底盘用深色（白底盘上透明的轮子看不出来），刻度从轮子底下透上来
  clear: { wheel: { color: '#dcecf7', rough: 0.05, clear: 1, opacity: 0.3 }, plate: '#1f2833', ink: '#d6e2ec', rim: 'chrome', card: '#f8f8f8', accent: '#2a6fb3' },
  wood: { wheel: 'wood', plate: '#efe6d4', ink: '#3a2a1b', rim: 'brass', card: '#f7f0e2', accent: '#7a3b1e' },
  mint: { wheel: { color: '#8fcfbc', rough: 0.3, clear: 0.7 }, plate: '#fbf8f2', ink: '#2c4a42', rim: 'chrome', card: '#fffdf8', accent: '#e46a7c' }
}
export const wheelOf = (key) => WHEELS[key] || WHEELS.black

function wheelMaterial(wl, seed) {
  const w = wl.wheel
  if (w === 'chrome' || w === 'brass') return K.trimMaterial(w)
  if (w === 'wood') return K.surfaceMaterial('walnut', (seed % 29) + 3, { uvScale: 1 })
  // 环境反射压低：正上方拍一大块亮面漆，满盘反出一大片白
  // 透明亚克力：真透射（看得到底下的底盘和刻度，边上有折射和高光），不用 opacity（浅色半透明叠在上面只会变成一块灰）
  if (w.opacity) return new THREE.MeshPhysicalMaterial({ color: new THREE.Color(w.color), roughness: 0.06, metalness: 0, transmission: 1, thickness: 0.08, ior: 1.49, clearcoat: 1, clearcoatRoughness: 0.05 })
  return new THREE.MeshPhysicalMaterial({ color: new THREE.Color(w.color), roughness: Math.max(0.3, w.rough), metalness: 0, clearcoat: w.clear * 0.55, clearcoatRoughness: 0.28, envMapIntensity: 0.3 })
}

/** 底盘（不转）：一圈分钟刻度 + 每个孔静止位置外面一个小点 */
function paintPlate(wl, holeAngles) {
  const S = 1024
  const c = K.mkCanvas(S, S)
  const g = K.ctx2d(c)
  const C = S / 2
  const R = S / 2
  g.fillStyle = wl.plate
  g.fillRect(0, 0, S, S)
  const rg = g.createRadialGradient(C, C, R * 0.6, C, C, R)
  rg.addColorStop(0, 'rgba(0,0,0,0)')
  rg.addColorStop(1, 'rgba(0,0,0,0.18)')
  g.fillStyle = rg
  g.fillRect(0, 0, S, S)
  const P = (a, r) => [C + Math.sin(a) * r * R, C - Math.cos(a) * r * R]
  g.strokeStyle = wl.ink
  for (let i = 0; i < 120; i += 1) {
    const a = (i / 120) * K.TAU
    const [x0, y0] = P(a, i % 10 === 0 ? 0.925 : 0.945)
    const [x1, y1] = P(a, 0.975)
    g.lineWidth = i % 10 === 0 ? 4 : 2
    g.beginPath()
    g.moveTo(x0, y0)
    g.lineTo(x1, y1)
    g.stroke()
  }
  g.fillStyle = wl.ink
  for (const a of holeAngles) {
    const [x, y] = P(a, 0.92)
    g.beginPath()
    g.arc(x, y, R * 0.012, 0, K.TAU)
    g.fill()
  }
  return c
}
/** 中间那张纸片 */
function paintCard(wl) {
  const S = 512
  const c = K.mkCanvas(S, S)
  const g = K.ctx2d(c)
  const C = S / 2
  g.fillStyle = wl.card
  g.fillRect(0, 0, S, S)
  g.strokeStyle = wl.accent
  g.lineWidth = 6
  g.beginPath()
  g.arc(C, C, S * 0.43, 0, K.TAU)
  g.stroke()
  g.lineWidth = 2
  g.beginPath()
  g.arc(C, C, S * 0.4, 0, K.TAU)
  g.stroke()
  g.fillStyle = wl.accent
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * K.TAU + Math.PI / 4
    g.beginPath()
    g.arc(C + Math.sin(a) * S * 0.3, C - Math.cos(a) * S * 0.3, S * 0.018, 0, K.TAU)
    g.fill()
  }
  g.fillStyle = 'rgba(0,0,0,0.12)'
  for (let i = 0; i < 3; i += 1) g.fillRect(C - S * 0.2, C - S * 0.08 + i * S * 0.07, S * 0.4, S * 0.022)
  return c
}

/**
 * 拨号转轮：o = { holes: [{ a（静止时的钟面角度）}], rH（孔中心半径）, hd（孔直径）, mask: 'circle' | 'square', stop（止挡钟面角度） }。
 * 返回 { group, wheel（转的那一组，素材嵌片加进去）, zInlay, RW }。
 */
export function makeDial(J, wl, o) {
  const RW = 1
  const RP = 1.12
  const group = new THREE.Group()
  // 底盘
  const plateTex = K.canvasTex(paintPlate(wl, o.holes.map((h) => h.a)))
  const plate = new THREE.Mesh(new THREE.CircleGeometry(RP, 160), new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.5, metalness: 0.05 }))
  plate.position.z = 0.05
  plate.receiveShadow = true
  group.add(plate)
  // 轮廓从外沿底下往上翻到里面（法线朝外 / 朝上）
  const rimPts = [new THREE.Vector2(RP + 0.07, 0)]
  for (let i = 12; i >= 0; i -= 1) {
    const a = (i / 12) * Math.PI
    rimPts.push(new THREE.Vector2(RP + 0.03 - Math.cos(a) * 0.035, 0.048 + Math.sin(a) * 0.04))
  }
  const rimGeo = new THREE.LatheGeometry(rimPts, 160)
  rimGeo.rotateX(Math.PI / 2)
  const rim = new THREE.Mesh(rimGeo, K.trimMaterial(wl.rim))
  rim.castShadow = true
  rim.receiveShadow = true
  group.add(rim)
  const under = new THREE.Mesh(new THREE.CircleGeometry(RP + 0.04, 96), new THREE.MeshStandardMaterial({ color: '#1a1a1a', roughness: 1 }))
  under.position.z = 0.02
  group.add(under)

  // 转轮（带孔）
  const shape = new THREE.Shape()
  shape.absarc(0, 0, RW, 0, K.TAU, false)
  const hr = o.hd / 2
  for (const h of o.holes) {
    const [x, y] = clockXY(h.a, o.rH)
    if (o.mask === 'square') shape.holes.push(K.roundRectHole(x - hr, y - hr, x + hr, y + hr, hr * 0.32))
    else {
      const p = new THREE.Path()
      p.absarc(x, y, hr, 0, K.TAU, true)
      shape.holes.push(p)
    }
  }
  const bevel = 0.012
  const wheelGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.062, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 48 })
  const wheelMesh = new THREE.Mesh(wheelGeo, wheelMaterial(wl, J.seed))
  wheelMesh.position.z = 0.058 + bevel
  wheelMesh.castShadow = true
  wheelMesh.receiveShadow = true
  const wheel = new THREE.Group()
  wheel.add(wheelMesh)
  group.add(wheel)

  // 中间的纸片 + 一圈金属
  const card = new THREE.Mesh(new THREE.CircleGeometry(0.34, 96), new THREE.MeshStandardMaterial({ map: K.canvasTex(paintCard(wl)), roughness: 0.85 }))
  card.position.z = 0.152
  card.receiveShadow = true
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.345, 0.014, 12, 120), K.trimMaterial(wl.rim))
  ring.position.z = 0.152
  ring.castShadow = true
  const cardBase = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.012, 64), new THREE.MeshStandardMaterial({ color: '#202020' }))
  cardBase.rotation.x = Math.PI / 2
  cardBase.position.z = 0.145
  group.add(cardBase, card, ring)

  // 止挡：外沿立一根小柱，伸进来一根金属钩（不挡孔）
  const stopIn = Math.max(0.86, o.rH + hr + 0.03)
  const stopOut = RP + 0.005
  const metal = K.trimMaterial(wl.rim)
  const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, stopOut - stopIn, 6, 16), metal)
  const [ax, ay] = clockXY(o.stop, (stopIn + stopOut) / 2)
  arm.position.set(ax, ay, 0.172)
  arm.rotation.z = -o.stop
  arm.castShadow = true
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 0.13, 24), metal)
  post.rotation.x = Math.PI / 2
  const [px, py] = clockXY(o.stop, stopOut)
  post.position.set(px, py, 0.11)
  post.castShadow = true
  group.add(arm, post)
  return { group, wheel, wheelMesh, zInlay: 0.053, RW, RP }
}
