/**
 * intro3d-mahjong-tiles.js —— 麻将组（intro3d-mahjong.js）的底座：真麻将牌（一整块圆角倒角的牌身，背面一截彩色、其余象牙白，
 * 分色是一条笔直的边、没有缝；牌背颜色可以是预设名或 #rrggbb；牌面刻字：红中 / 發 / 白板 / 万筒条 / 东南西北，凹刻用法线贴图）、素材面（共用一张素材贴图、按 cover 裁切的着色器材质）、
 * 地面素材格（台呢上一块圆角素材 + 一圈软阴影）、姿态工具（绕棱翻转、贴地约束）。
 *
 * 牌的局部坐标：宽 TW 沿 x、高 TH 沿 y（字头朝 +y）、厚 TT 沿 z（牌面朝 +z），原点在牌的正中心。
 * 全部确定性（不碰 Math.random / Date）。只在 intro3d-mahjong*.js 里用。
 */
import * as THREE from 'three'
import * as K from './intro3d-kit.js'

export const BACKS = { green: '#12804a', blue: '#2157b2', yellow: '#e2a92c', red: '#b22a33', black: '#1b1c20', pink: '#e386a1', purple: '#6342a4' }
export const IVORY = '#f3efe2'
const INK = { red: '#c4161c', green: '#0c6b38', blue: '#1b4797', black: '#1d1f2a' }
const NUMS = ['一', '二', '三', '四', '五', '六', '七', '八', '九']
const WINDS = ['東', '南', '西', '北']
/** 素材面：一小半受光（牌的影子能落上去）、大半自发光（颜色接近原片，铺满整屏交接时不跳） */
export const MEDIA_LIT = 0.3
export const MEDIA_EMI = 0.8
/** 牌面上嵌素材的那一块（占牌面的比例） */
export const INLAY = { w: 0.8, h: 0.83 }

const serif = (px) => K.fontCss('serif', px)

// ── 牌面花色 ────────────────────────────────────────────────────────

const TONG = {
  1: [[0.5, 0.5, 'M']],
  2: [[0.5, 0.27, 'G'], [0.5, 0.73, 'B']],
  3: [[0.25, 0.2, 'B'], [0.5, 0.5, 'R'], [0.75, 0.8, 'G']],
  4: [[0.3, 0.28, 'B'], [0.7, 0.28, 'G'], [0.3, 0.72, 'G'], [0.7, 0.72, 'B']],
  5: [[0.27, 0.24, 'B'], [0.73, 0.24, 'G'], [0.5, 0.5, 'R'], [0.27, 0.76, 'G'], [0.73, 0.76, 'B']],
  6: [[0.3, 0.18, 'G'], [0.7, 0.18, 'G'], [0.3, 0.5, 'R'], [0.7, 0.5, 'R'], [0.3, 0.82, 'R'], [0.7, 0.82, 'R']],
  7: [[0.22, 0.13, 'G'], [0.5, 0.23, 'G'], [0.78, 0.33, 'G'], [0.3, 0.6, 'R'], [0.7, 0.6, 'R'], [0.3, 0.84, 'R'], [0.7, 0.84, 'R']],
  8: [[0.3, 0.14, 'B'], [0.7, 0.14, 'B'], [0.3, 0.38, 'B'], [0.7, 0.38, 'B'], [0.3, 0.62, 'B'], [0.7, 0.62, 'B'], [0.3, 0.86, 'B'], [0.7, 0.86, 'B']],
  9: [[0.22, 0.18, 'B'], [0.5, 0.18, 'B'], [0.78, 0.18, 'B'], [0.22, 0.5, 'R'], [0.5, 0.5, 'R'], [0.78, 0.5, 'R'], [0.22, 0.82, 'G'], [0.5, 0.82, 'G'], [0.78, 0.82, 'G']]
}
const TONG_R = { 1: 0.36, 2: 0.2, 3: 0.16, 4: 0.17, 5: 0.15, 6: 0.14, 7: 0.115, 8: 0.105, 9: 0.115 }
const TIAO = {
  2: [[0.5, 0.28, 'G'], [0.5, 0.72, 'G']],
  3: [[0.5, 0.28, 'G'], [0.3, 0.72, 'G'], [0.7, 0.72, 'G']],
  4: [[0.3, 0.28, 'G'], [0.7, 0.28, 'G'], [0.3, 0.72, 'G'], [0.7, 0.72, 'G']],
  5: [[0.25, 0.25, 'G'], [0.75, 0.25, 'G'], [0.5, 0.5, 'R'], [0.25, 0.75, 'G'], [0.75, 0.75, 'G']],
  6: [[0.22, 0.28, 'G'], [0.5, 0.28, 'G'], [0.78, 0.28, 'G'], [0.22, 0.72, 'G'], [0.5, 0.72, 'G'], [0.78, 0.72, 'G']],
  7: [[0.5, 0.15, 'R'], [0.22, 0.48, 'G'], [0.5, 0.48, 'G'], [0.78, 0.48, 'G'], [0.22, 0.8, 'G'], [0.5, 0.8, 'G'], [0.78, 0.8, 'G']],
  8: [[0.18, 0.28, 'G'], [0.39, 0.28, 'G'], [0.61, 0.28, 'G'], [0.82, 0.28, 'G'], [0.18, 0.72, 'G'], [0.39, 0.72, 'G'], [0.61, 0.72, 'G'], [0.82, 0.72, 'G']],
  9: [[0.22, 0.2, 'G'], [0.5, 0.2, 'R'], [0.78, 0.2, 'G'], [0.22, 0.5, 'G'], [0.5, 0.5, 'R'], [0.78, 0.5, 'G'], [0.22, 0.8, 'G'], [0.5, 0.8, 'R'], [0.78, 0.8, 'G']]
}
const TIAO_LEN = { 2: 0.36, 3: 0.36, 4: 0.36, 5: 0.26, 6: 0.36, 7: 0.25, 8: 0.36, 9: 0.25 }
const inkOf = (k) => (k === 'R' ? INK.red : k === 'G' ? INK.green : INK.blue)

function dot(g, x, y, r, col, mono) {
  g.lineWidth = r * 0.22
  g.strokeStyle = mono ? '#fff' : col
  g.beginPath()
  g.arc(x, y, r * 0.86, 0, K.TAU)
  g.stroke()
  g.fillStyle = mono ? '#fff' : col
  g.beginPath()
  g.arc(x, y, r * 0.48, 0, K.TAU)
  g.fill()
  if (!mono) {
    g.fillStyle = IVORY
    g.beginPath()
    g.arc(x, y, r * 0.17, 0, K.TAU)
    g.fill()
  }
}

function stick(g, x, y, w, len, col, mono) {
  g.fillStyle = mono ? '#fff' : col
  g.beginPath()
  g.roundRect(x - w / 2, y - len / 2, w, len, w * 0.45)
  g.fill()
  if (!mono) {
    // 竹节：两道浅色横线
    g.fillStyle = 'rgba(255,255,255,0.55)'
    for (const f of [-0.17, 0.17]) g.fillRect(x - w * 0.5, y + len * f - w * 0.08, w, w * 0.16)
  }
}

/** 一条：一只小雀（绿身、红冠、蓝尾） */
function bird(g, w, h, mono) {
  const c = (col) => (mono ? '#fff' : col)
  g.strokeStyle = c(INK.blue)
  g.lineWidth = w * 0.035
  g.lineCap = 'round'
  for (const [x1, y1] of [[0.16, 0.84], [0.25, 0.9], [0.35, 0.92]]) {
    g.beginPath()
    g.moveTo(w * 0.42, h * 0.64)
    g.quadraticCurveTo(w * 0.3, h * 0.8, w * x1, h * y1)
    g.stroke()
  }
  g.fillStyle = c(INK.green)
  g.beginPath()
  g.ellipse(w * 0.52, h * 0.55, w * 0.2, h * 0.14, -0.55, 0, K.TAU)
  g.fill()
  g.fillStyle = c(INK.red)
  g.beginPath()
  g.arc(w * 0.66, h * 0.36, w * 0.09, 0, K.TAU)
  g.fill()
  g.beginPath()
  g.moveTo(w * 0.74, h * 0.34)
  g.lineTo(w * 0.86, h * 0.37)
  g.lineTo(w * 0.74, h * 0.4)
  g.fill()
  g.strokeStyle = c(INK.red)
  g.lineWidth = w * 0.022
  g.beginPath()
  g.moveTo(w * 0.5, h * 0.66)
  g.lineTo(w * 0.47, h * 0.76)
  g.moveTo(w * 0.58, h * 0.65)
  g.lineTo(w * 0.58, h * 0.76)
  g.stroke()
}

/** 花色画进画布（mono = 白色剪影，做凹刻的遮罩） */
function paintGlyph(g, w, h, gl, mono) {
  const c = (col) => (mono ? '#ffffff' : col)
  const t = gl.t
  const n = Math.max(1, Math.min(9, gl.n || 1))
  g.save()
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  if (t === 'zhong') {
    g.fillStyle = c(INK.red)
    g.font = serif(h * 0.6)
    g.fillText('中', w / 2, h * 0.52)
  } else if (t === 'fa') {
    g.fillStyle = c(INK.green)
    g.font = serif(h * 0.52)
    g.fillText('發', w / 2, h * 0.52)
  } else if (t === 'bai') {
    g.strokeStyle = c(INK.blue)
    g.lineWidth = w * 0.05
    g.beginPath()
    g.roundRect(w * 0.2, h * 0.17, w * 0.6, h * 0.66, w * 0.04)
    g.stroke()
    g.lineWidth = w * 0.018
    g.beginPath()
    g.roundRect(w * 0.28, h * 0.23, w * 0.44, h * 0.54, w * 0.02)
    g.stroke()
  } else if (t === 'wan') {
    g.fillStyle = c(INK.blue)
    g.font = serif(h * 0.29)
    g.fillText(NUMS[n - 1], w / 2, h * 0.27)
    g.fillStyle = c(INK.red)
    g.font = serif(h * 0.4)
    g.fillText('萬', w / 2, h * 0.68)
  } else if (t === 'feng') {
    g.fillStyle = c(INK.blue)
    g.font = serif(h * 0.55)
    g.fillText(WINDS[(gl.n || 0) % 4], w / 2, h * 0.52)
  } else if (t === 'tong') {
    const ix = (u) => w * (0.12 + u * 0.76)
    const iy = (v) => h * (0.1 + v * 0.8)
    if (n === 1) {
      const r = w * TONG_R[1]
      const x = w / 2
      const y = h / 2
      g.lineWidth = r * 0.12
      for (const [k, col] of [[1, INK.green], [0.78, INK.red], [0.56, INK.blue]]) {
        g.strokeStyle = c(col)
        g.beginPath()
        g.arc(x, y, r * k, 0, K.TAU)
        g.stroke()
      }
      // 一筒中间那圈花瓣
      g.fillStyle = c(INK.green)
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * K.TAU
        g.beginPath()
        g.arc(x + Math.cos(a) * r * 0.67, y + Math.sin(a) * r * 0.67, r * 0.07, 0, K.TAU)
        g.fill()
      }
      g.fillStyle = c(INK.red)
      g.beginPath()
      g.arc(x, y, r * 0.3, 0, K.TAU)
      g.fill()
    } else {
      for (const [u, v, k] of TONG[n]) dot(g, ix(u), iy(v), w * TONG_R[n], inkOf(k), mono)
    }
  } else if (t === 'tiao') {
    if (n === 1) bird(g, w, h, mono)
    else {
      const ix = (u) => w * (0.12 + u * 0.76)
      const iy = (v) => h * (0.1 + v * 0.8)
      for (const [u, v, k] of TIAO[n]) stick(g, ix(u), iy(v), w * 0.085, h * 0.8 * TIAO_LEN[n], inkOf(k), mono)
    }
  } else if (t === 'frame') {
    // 嵌素材那一块四周刻的边框（两道细线 + 四角小圆点）
    const x0 = w * (0.5 - INLAY.w / 2)
    const y0 = h * (0.5 - INLAY.h / 2)
    const iw = w * INLAY.w
    const ih = h * INLAY.h
    g.strokeStyle = c(INK.green)
    g.lineWidth = w * 0.016
    const e1 = w * 0.038
    g.beginPath()
    g.roundRect(x0 - e1, y0 - e1, iw + 2 * e1, ih + 2 * e1, w * 0.05)
    g.stroke()
    g.lineWidth = w * 0.009
    const e2 = w * 0.014
    g.beginPath()
    g.roundRect(x0 - e2, y0 - e2, iw + 2 * e2, ih + 2 * e2, w * 0.035)
    g.stroke()
    g.fillStyle = c(INK.red)
    for (const [x, y] of [[x0 - e1, y0 - e1], [x0 + iw + e1, y0 - e1], [x0 - e1, y0 + ih + e1], [x0 + iw + e1, y0 + ih + e1]]) {
      g.beginPath()
      g.arc(x, y, w * 0.018, 0, K.TAU)
      g.fill()
    }
  }
  g.restore()
}

/** 遮罩（白 = 刻进去）→ 法线贴图：先糊一下做出圆润的刻槽边，再求梯度 */
function engraveNormal(mask, strength) {
  const w = mask.width
  const h = mask.height
  const src = mask.getContext('2d').getImageData(0, 0, w, h).data
  let H = new Float32Array(w * h)
  for (let i = 0; i < w * h; i += 1) H[i] = src[i * 4] / 255
  const tmp = new Float32Array(w * h)
  for (let pass = 0; pass < 2; pass += 1) {
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        let s = 0
        let c = 0
        for (let d = -1; d <= 1; d += 1) {
          const xx = x + d
          if (xx >= 0 && xx < w) {
            s += H[y * w + xx]
            c += 1
          }
        }
        tmp[y * w + x] = s / c
      }
    }
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        let s = 0
        let c = 0
        for (let d = -1; d <= 1; d += 1) {
          const yy = y + d
          if (yy >= 0 && yy < h) {
            s += tmp[yy * w + x]
            c += 1
          }
        }
        H[y * w + x] = s / c
      }
    }
  }
  const out = K.mkCanvas(w, h)
  const og = out.getContext('2d')
  const im = og.createImageData(w, h)
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const l = H[y * w + Math.max(0, x - 1)]
      const r = H[y * w + Math.min(w - 1, x + 1)]
      const u = H[Math.max(0, y - 1) * w + x]
      const b = H[Math.min(h - 1, y + 1) * w + x]
      // 刻槽 = 低下去：法线朝刻槽外侧斜
      let nx = (r - l) * strength
      let ny = -(b - u) * strength
      let nz = 1
      const len = Math.hypot(nx, ny, nz)
      nx /= len
      ny /= len
      nz /= len
      const k = (y * w + x) * 4
      im.data[k] = (nx * 0.5 + 0.5) * 255
      im.data[k + 1] = (ny * 0.5 + 0.5) * 255
      im.data[k + 2] = (nz * 0.5 + 0.5) * 255
      im.data[k + 3] = 255
    }
  }
  og.putImageData(im, 0, 0)
  H = null
  return out
}

/** 象牙白牌面底色：中间亮一点、边上暗一点，带极细的颗粒 */
function paintIvory(g, w, h, seed) {
  const rg = g.createRadialGradient(w / 2, h / 2, w * 0.1, w / 2, h / 2, Math.hypot(w, h) * 0.6)
  rg.addColorStop(0, '#f7f3e8')
  rg.addColorStop(1, '#e8e1cf')
  g.fillStyle = rg
  g.fillRect(0, 0, w, h)
  for (let i = 0; i < 260; i += 1) {
    g.fillStyle = `rgba(150,130,100,${0.02 + K.hash(i, seed, 41) * 0.035})`
    g.fillRect(K.hash(i, seed, 42) * w, K.hash(i, seed, 43) * h, 1.4, 1.4)
  }
}

export const glyphKey = (gl) => `${gl.t}${gl.n ?? ''}`

/** 牌面花色序列：kind = zhong / fa / bai / wan / tong / tiao / feng / mix */
export function glyphList(kind, count, rnd) {
  const out = []
  const pool = [{ t: 'zhong' }, { t: 'fa' }, { t: 'bai' }]
  for (let n = 1; n <= 9; n += 1) pool.push({ t: 'wan', n }, { t: 'tong', n }, { t: 'tiao', n })
  for (let n = 0; n < 4; n += 1) pool.push({ t: 'feng', n })
  for (let i = 0; i < count; i += 1) {
    if (kind === 'zhong' || kind === 'fa' || kind === 'bai') out.push({ t: kind })
    else if (kind === 'wan' || kind === 'tong' || kind === 'tiao') out.push({ t: kind, n: (i % 9) + 1 })
    else if (kind === 'feng') out.push({ t: 'feng', n: i % 4 })
    else out.push(pool[Math.floor(rnd() * pool.length) % pool.length])
  }
  return out
}

/** 一张牌用什么花色（单牌风格） */
export function singleGlyph(kind) {
  if (kind === 'fa' || kind === 'bai') return { t: kind }
  if (kind === 'wan' || kind === 'tong' || kind === 'tiao') return { t: kind, n: 1 }
  if (kind === 'feng') return { t: 'feng', n: 0 }
  return { t: 'zhong' }
}

// ── 几何体 / 材质 ──────────────────────────────────────────────────

/** 圆角矩形平面（UV 0..1 铺满） */
export function roundRectGeo(w, h, r) {
  const geo = new THREE.ShapeGeometry(K.roundRectShape(-w / 2, -h / 2, w / 2, h / 2, Math.max(0, r)), 8)
  const pos = geo.attributes.position
  const uv = geo.attributes.uv
  for (let i = 0; i < pos.count; i += 1) uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h + 0.5)
  uv.needsUpdate = true
  return geo
}

/**
 * 素材材质：直接用素材那张贴图（视频每帧只传一次），在顶点着色器里按 cover（vec4：scale.xy, offset.xy）裁切，
 * cover 是引用 —— 改它的值下一帧就生效（铺满时一路重算）。
 */
export function mediaMaterial(m, cover, o = {}) {
  const lit = o.lit ?? MEDIA_LIT
  const emi = o.emi ?? MEDIA_EMI
  // Lambert：没有高光 / 环境反射（Standard 的环境高光会在素材上蒙一层灰雾，和最后整屏的原片对不上）
  const mat = new THREE.MeshLambertMaterial({
    map: m.tex,
    emissiveMap: m.tex,
    color: new THREE.Color(lit, lit, lit),
    emissive: new THREE.Color(emi, emi, emi)
  })
  if (o.alphaMap) {
    mat.alphaMap = o.alphaMap
    mat.transparent = true
    mat.depthWrite = false
  }
  if (o.transparent) mat.transparent = true
  if (o.clip) mat.clippingPlanes = [o.clip]
  mat.userData.cover = cover
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uCover = { value: cover }
    sh.vertexShader =
      'uniform vec4 uCover;\n' +
      sh.vertexShader.replace(
        '#include <uv_vertex>',
        '#include <uv_vertex>\n#ifdef USE_MAP\n\tvMapUv = uv * uCover.xy + uCover.zw;\n#endif\n#ifdef USE_EMISSIVEMAP\n\tvEmissiveMapUv = uv * uCover.xy + uCover.zw;\n#endif'
      )
  }
  mat.customProgramCacheKey = () => 'mj-cover'
  return mat
}

/** 换素材（同一个材质，换贴图不用重新编译） */
export function setMediaOf(mat, m) {
  if (mat.map !== m.tex) {
    mat.map = m.tex
    mat.emissiveMap = m.tex
  }
}

let haloTex = null
/** 地面素材格四周的一圈软阴影（像嵌进台呢里） */
function halo() {
  if (haloTex) return haloTex
  const c = K.mkCanvas(128, 128)
  const g = c.getContext('2d')
  g.fillStyle = '#000'
  g.fillRect(0, 0, 128, 128)
  g.filter = 'blur(9px)'
  g.fillStyle = '#fff'
  g.fillRect(22, 22, 84, 84)
  haloTex = K.canvasTex(c, { color: false, mip: false })
  return haloTex
}

/**
 * 地面素材格：台呢上一块圆角素材（z 很低，牌能压在上面、影子能落上去）+ 四周一圈软阴影。
 * setRect 改位置大小（大小变了就重建几何体，圆角跟着真实尺寸走），cover 按当前宽高比重算。
 */
export function makeWindow(scene, m, x, y, w, h, o = {}) {
  const cover = new THREE.Vector4(1, 1, 0, 0)
  const mat = mediaMaterial(m, cover, o)
  let r = o.r ?? Math.min(w, h) * 0.045
  const mesh = new THREE.Mesh(roundRectGeo(w, h, r), mat)
  mesh.receiveShadow = true
  mesh.position.set(x, y, o.z ?? 0.0006)
  scene.add(mesh)
  let ring = null
  if (o.halo !== false) {
    const hm = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: o.haloOpacity ?? 0.42, alphaMap: halo(), depthWrite: false })
    ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), hm)
    ring.position.set(x, y, 0.0003)
    ring.scale.set(w * 1.5, h * 1.5, 1)
    ring.renderOrder = -1
    scene.add(ring)
  }
  const win = {
    mesh,
    mat,
    cover,
    ring,
    m,
    rect: { x, y, w, h, r },
    setMedia(m2) {
      win.m = m2
      setMediaOf(mat, m2)
      win.fit()
    },
    fit() {
      cover.copy(K.coverVec(win.m.aspect, win.rect.w / Math.max(1e-6, win.rect.h), win.m.focus))
    },
    setRect(x2, y2, w2, h2, r2 = win.rect.r) {
      const R0 = win.rect
      if (Math.abs(w2 - R0.w) > 1e-5 || Math.abs(h2 - R0.h) > 1e-5 || Math.abs(r2 - R0.r) > 1e-5) {
        mesh.geometry.dispose()
        mesh.geometry = roundRectGeo(w2, h2, r2)
      }
      win.rect = { x: x2, y: y2, w: w2, h: h2, r: r2 }
      mesh.position.x = x2
      mesh.position.y = y2
      if (ring) {
        ring.position.set(x2, y2, ring.position.z)
        ring.scale.set(w2 * 1.5, h2 * 1.5, 1)
      }
      win.fit()
    },
    set visible(v) {
      mesh.visible = v
      if (ring) ring.visible = v
    },
    get visible() {
      return mesh.visible
    }
  }
  win.fit()
  return win
}

const HEX = /^#[0-9a-f]{6}$/i
/** 牌背颜色：预设名（green / blue…）或 #rrggbb，认不出来用翠绿 */
export function backColor(backKey) {
  const k = String(backKey || '')
  return BACKS[k] || (HEX.test(k) ? k : BACKS.green)
}

/**
 * 牌身材质：一块牌只有一个牌身（同一个圆角倒角），按牌身局部坐标 z 分色 —— z < split 是彩色牌背、以上是象牙白，
 * 分色线是一条笔直的边（fwidth 抗锯齿），没有缝、没有两块的感觉。正面那一片（贴花色）另用 faceMat。
 * 每次调用都新建（克隆不会带上 onBeforeCompile，拖影要自己的一份）。
 */
function bodyMaterial(split, back, o = {}) {
  const mat = new THREE.MeshPhysicalMaterial({ color: IVORY, roughness: 0.38, clearcoat: 0.47, clearcoatRoughness: 0.31, envMapIntensity: 0.5, ...o })
  const backCol = new THREE.Color(back)
  mat.userData.backColor = backCol
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uBackCol = { value: backCol }
    sh.uniforms.uSplit = { value: split }
    sh.vertexShader = 'varying float vTileZ;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvTileZ = position.z;')
    sh.fragmentShader =
      'uniform vec3 uBackCol;\nuniform float uSplit;\nvarying float vTileZ;\n' +
      sh.fragmentShader.replace(
        '#include <color_fragment>',
        '#include <color_fragment>\n\tfloat kbW = max(fwidth(vTileZ), 1e-5);\n\tdiffuseColor.rgb = mix(uBackCol, diffuseColor.rgb, smoothstep(uSplit - kbW, uSplit + kbW, vTileZ));'
      )
  }
  mat.customProgramCacheKey = () => 'mj-tile-body'
  return mat
}

/**
 * 一套牌（同一个尺寸）：几何体（一整块圆角倒角的牌身，背面一截是彩色、其余象牙白，像真麻将那样是一体的）、材质、牌面贴图缓存。
 * TH = 牌高（世界单位，画面高 = 2），宽 0.75·TH、厚 0.52·TH（真麻将 30 × 40 × 20 左右）。
 * backKey = 牌背颜色（BACKS 里的名字或 #rrggbb）。
 */
export function makeKit(TH, backKey, seed) {
  const TW = TH * 0.75
  const TT = TH * 0.52
  const b = TW * 0.075
  const rad = TW * 0.13
  const backT = TT * 0.36
  const capW = TW - 2 * b
  const capH = TH - 2 * b
  // 一整块：挤出深度 = 牌厚 − 两头倒角；splitCaps 分组 0 正面（贴花色）/ 1 背面 / 2 侧面和倒角
  const shape = K.roundRectShape(-TW / 2 + b, -TH / 2 + b, TW / 2 - b, TH / 2 - b, Math.max(0.001, rad - b))
  const raw = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.0005, TT - 2 * b), bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: 0, bevelSegments: 4, curveSegments: 10 })
  const geo = K.splitCaps(raw, (x, y, gi) => [gi === 1 ? 0.5 - x / capW : x / capW + 0.5, y / capH + 0.5])
  geo.computeBoundingBox()
  geo.translate(0, 0, -TT / 2 - geo.boundingBox.min.z)
  geo.computeBoundingBox()
  geo.computeBoundingSphere()
  const split = -TT / 2 + backT
  const back = backColor(backKey)
  // 覆膜不要太亮太锐：正上方的台灯会在平的牌面上照出一块死白
  const bodyMat = bodyMaterial(split, back)
  const newBodyMat = (o) => bodyMaterial(split, back, o)
  const FW = 300
  const FH = Math.round((FW * capH) / capW)
  const faces = new Map()
  function faceMat(gl) {
    const key = glyphKey(gl)
    let mat = faces.get(key)
    if (mat) return mat
    const col = K.mkCanvas(FW, FH)
    const g = K.ctx2d(col)
    paintIvory(g, FW, FH, seed + faces.size * 7)
    paintGlyph(g, FW, FH, gl, false)
    const mask = K.mkCanvas(FW, FH)
    const mg = mask.getContext('2d')
    mg.fillStyle = '#000'
    mg.fillRect(0, 0, FW, FH)
    paintGlyph(mg, FW, FH, gl, true)
    mat = new THREE.MeshPhysicalMaterial({
      map: K.canvasTex(col),
      normalMap: K.canvasTex(engraveNormal(mask, 1.3), { color: false }),
      roughness: 0.38,
      clearcoat: 0.45,
      clearcoatRoughness: 0.32,
      envMapIntensity: 0.5
    })
    faces.set(key, mat)
    return mat
  }
  const inlayW = capW * INLAY.w
  const inlayH = capH * INLAY.h
  const inlayGeo = roundRectGeo(inlayW, inlayH, Math.min(inlayW, inlayH) * 0.06)
  const capGeo = roundRectGeo(capW, capH, Math.max(0.001, rad - b))
  return { TW, TH, TT, b, capW, capH, inlayW, inlayH, split, geo, bodyMat, newBodyMat, faceMat, inlayGeo, capGeo }
}

/** 一张牌：Group（一整块牌身 + 可选的素材嵌片）；牌身材质组 0 正面花色 / 1 背面 / 2 侧面（背面和侧面按高度分色） */
export function makeTile(kit, scene, gl) {
  const g = new THREE.Group()
  const body = new THREE.Mesh(kit.geo, [kit.faceMat(gl), kit.bodyMat, kit.bodyMat])
  body.castShadow = true
  body.receiveShadow = true
  g.add(body)
  scene.add(g)
  const tile = {
    g,
    body,
    gl,
    inlay: null,
    setGlyph(gl2) {
      if (glyphKey(gl2) === glyphKey(tile.gl)) return
      tile.gl = gl2
      body.material = [kit.faceMat(gl2), kit.bodyMat, kit.bodyMat]
    },
    /** 牌面嵌一块素材：kind = 'inlay'（中间一块，四周刻边框）/ 'cap'（铺满整个牌面，拼图用） */
    addInlay(m, kind = 'inlay') {
      const cover = new THREE.Vector4(1, 1, 0, 0)
      const mat = mediaMaterial(m, cover)
      const mesh = new THREE.Mesh(kind === 'cap' ? kit.capGeo : kit.inlayGeo, mat)
      mesh.position.z = kit.TT / 2 + 0.0012
      mesh.receiveShadow = true
      g.add(mesh)
      const w = kind === 'cap' ? kit.capW : kit.inlayW
      const h = kind === 'cap' ? kit.capH : kit.inlayH
      tile.inlay = { mesh, mat, cover, w, h, m, kind }
      if (kind === 'inlay') tile.setGlyph({ t: 'frame' })
      tile.setInlay(m)
      return tile.inlay
    },
    /** 嵌片换素材；sub = 拼图时这张牌占整幅的哪一块（cover 已经算好的 vec4），不给就按嵌片自己的比例裁 */
    setInlay(m, sub) {
      const I = tile.inlay
      if (!I) return
      I.m = m
      setMediaOf(I.mat, m)
      if (sub) I.cover.copy(sub)
      else I.cover.copy(K.coverVec(m.aspect, I.w / I.h, m.focus))
    },
    showInlay(v) {
      if (tile.inlay) tile.inlay.mesh.visible = v
    }
  }
  return tile
}

/** 拼图：整幅（Gx0, Gy0, Gw, Gh）按素材 cover，取其中一块（x0, y0, w, h）对应的 cover */
export function subCover(m, G, x0, y0, w, h, out = new THREE.Vector4()) {
  const C = K.coverVec(m.aspect, G.w / G.h, m.focus)
  const u0 = (x0 - G.x0) / G.w
  const v0 = (y0 - G.y0) / G.h
  return out.set(C.x * (w / G.w), C.y * (h / G.h), C.z + C.x * u0, C.w + C.y * v0)
}

// ── 姿态 ───────────────────────────────────────────────────────────

export const AX = new THREE.Vector3(1, 0, 0)
export const AY = new THREE.Vector3(0, 1, 0)
export const AZ = new THREE.Vector3(0, 0, 1)
const _q = new THREE.Quaternion()
const _m = new THREE.Matrix4()
export const Q0 = new THREE.Quaternion()
/** 背面朝上（绕竖轴翻过去：字头方向不变） */
export const QD = new THREE.Quaternion().setFromAxisAngle(AY, Math.PI)
export const qAxis = (axis, ang) => new THREE.Quaternion().setFromAxisAngle(axis, ang)

export function pose(x = 0, y = 0, z = 0, q) {
  return { p: new THREE.Vector3(x, y, z), q: q ? q.clone() : new THREE.Quaternion() }
}
export function copyPose(out, src) {
  out.p.copy(src.p)
  out.q.copy(src.q)
  return out
}
export function lerpPose(out, a, b, k) {
  out.p.lerpVectors(a.p, b.p, k)
  out.q.slerpQuaternions(a.q, b.q, k)
  return out
}
/** 绕一条轴线（过 pivot、方向 axis）转 ang：位置和朝向一起转 */
export function rotAbout(src, axis, pivot, ang, out) {
  _q.setFromAxisAngle(axis, ang)
  out.p.copy(src.p).sub(pivot).applyQuaternion(_q).add(pivot)
  out.q.copy(src.q).premultiply(_q)
  return out
}
/** 这个朝向下，牌中心到最低点的高度（贴地约束：中心 z 不能比它低，翻转时不穿桌） */
export function restZ(kit, q) {
  _m.makeRotationFromQuaternion(q)
  const e = _m.elements
  return Math.abs(e[2]) * kit.TW * 0.5 + Math.abs(e[6]) * kit.TH * 0.5 + Math.abs(e[10]) * kit.TT * 0.5
}
/** 这个朝向下，牌沿水平方向 d 的半宽（翻滚时找棱） */
export function extentAlong(kit, q, d) {
  _m.makeRotationFromQuaternion(q)
  const e = _m.elements
  const dx = d.x
  const dy = d.y
  return Math.abs(e[0] * dx + e[1] * dy) * kit.TW * 0.5 + Math.abs(e[4] * dx + e[5] * dy) * kit.TH * 0.5 + Math.abs(e[8] * dx + e[9] * dy) * kit.TT * 0.5
}
/** 把姿态放到牌上（floor = 地面高度；默认台呢 0） */
export function applyPose(tile, kit, P, floor = 0) {
  tile.g.position.copy(P.p)
  const z0 = floor + restZ(kit, P.q)
  if (tile.g.position.z < z0) tile.g.position.z = z0
  tile.g.quaternion.copy(P.q)
}
/** 牌面现在朝不朝上（> 0 朝上） */
export function faceUp(q) {
  _m.makeRotationFromQuaternion(q)
  return _m.elements[10]
}
