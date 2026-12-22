/**
 * 音乐场景 表情包 MV（mememv.js）的贴图：全部在画布上程序生成（不带任何受版权保护的表情包照片），
 * 外加 resources/mg/textures 里的 CC0 照片贴图（混凝土、灰泥、木头、纸箱、毛毡、皮革…）。
 *
 * - 毛皮（furCanvas）：底色 + 斑块 / 虎斑条纹，再按底下的颜色描几千根短毛；
 * - 表情包猫脸（faceCanvas）：照片质感的猫脸正面（哭猫、震惊、得意、委屈、尖叫、臭脸、开心、凝视、吐舌、斜眼、老鼠），
 *   贴在方块头正面，侧面接着照片边缘拉伸（mememv-cast.js 按位置投影 UV）；用户自己的照片走 photoFaceCanvas；
 * - 场景贴图：砖墙、草地、地砖、木板、锈铁、天鹅绒、柏油路、水面、火焰序列帧、天空渐变、云、星云、地球、月亮、铁丝网、
 *   羽毛、头发、毛线、蘑菇斑点、草编、牛仔布、玫瑰、小花、轮胎、窗户、告示牌、彩旗。
 *
 * 同一组参数只画一次（memo），画面每一帧都只由时间决定。
 */
import * as THREE from 'three'
import * as K from './intro3d-kit.js'

const memoMap = new Map()
/** 同一个 key 只生成一次 */
export function memo(key, make) {
  let v = memoMap.get(key)
  if (v === undefined) {
    v = make()
    memoMap.set(key, v)
  }
  return v
}

export const mk = (w, h) => K.mkCanvas(w, h)
const ctx = (c) => K.ctx2d(c)

/** 画布 → 贴图（repeat 给了就平铺） */
export function toTex(c, o = {}) {
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = o.data ? THREE.NoColorSpace : THREE.SRGBColorSpace
  t.anisotropy = 4
  if (o.repeat) {
    t.wrapS = THREE.RepeatWrapping
    t.wrapT = THREE.RepeatWrapping
    t.repeat.set(o.repeat[0], o.repeat[1])
  }
  if (o.clamp) {
    t.wrapS = THREE.ClampToEdgeWrapping
    t.wrapT = THREE.ClampToEdgeWrapping
  }
  t.needsUpdate = true
  return t
}
/** 同一张贴图换一个平铺次数（共用图像） */
export function rep(tex, x, y) {
  const t = tex.clone()
  t.wrapS = THREE.RepeatWrapping
  t.wrapT = THREE.RepeatWrapping
  t.repeat.set(x, y)
  t.needsUpdate = true
  return t
}

// ── 颜色 ───────────────────────────────────────────────────────────

export function hexRgb(hex) {
  const s = String(hex || '#888888').replace('#', '')
  const v = parseInt(s.length === 3 ? s.split('').map((x) => x + x).join('') : s.slice(0, 6), 16) || 0
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255]
}
export const rgbStr = (r, g, b, a = 1) => `rgba(${Math.round(K.clamp(r, 0, 255))},${Math.round(K.clamp(g, 0, 255))},${Math.round(K.clamp(b, 0, 255))},${a})`
/** k > 0 提亮、k < 0 压暗（-1..1） */
export function shade(hex, k, a = 1) {
  const [r, g, b] = hexRgb(hex)
  if (k >= 0) return rgbStr(r + (255 - r) * k, g + (255 - g) * k, b + (255 - b) * k, a)
  return rgbStr(r * (1 + k), g * (1 + k), b * (1 + k), a)
}
export function mixHex(a, b, k) {
  const A = hexRgb(a)
  const B = hexRgb(b)
  return rgbStr(K.lerp(A[0], B[0], k), K.lerp(A[1], B[1], k), K.lerp(A[2], B[2], k))
}
export function hsl(h, s, l) {
  return new THREE.Color().setHSL(((h % 1) + 1) % 1, s, l)
}

// ── 噪声 ───────────────────────────────────────────────────────────

function vhash(x, y, s) {
  return K.hash(x | 0, y | 0, s | 0)
}
/** 可平铺的值噪声（period 格一圈） */
export function vnoise(x, y, seed = 0, period = 0) {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const fx = x - xi
  const fy = y - yi
  const wrap = (v) => (period ? ((v % period) + period) % period : v)
  const a = vhash(wrap(xi), wrap(yi), seed)
  const b = vhash(wrap(xi + 1), wrap(yi), seed)
  const c = vhash(wrap(xi), wrap(yi + 1), seed)
  const d = vhash(wrap(xi + 1), wrap(yi + 1), seed)
  const ux = fx * fx * (3 - 2 * fx)
  const uy = fy * fy * (3 - 2 * fy)
  return K.lerp(K.lerp(a, b, ux), K.lerp(c, d, ux), uy)
}
export function fbm(x, y, seed = 0, oct = 4, period = 0) {
  let s = 0
  let amp = 0.5
  let f = 1
  let norm = 0
  for (let i = 0; i < oct; i++) {
    s += amp * vnoise(x * f, y * f, seed + i * 17, period ? period * f : 0)
    norm += amp
    amp *= 0.5
    f *= 2
  }
  return s / norm
}

/** 整张画布逐像素加颗粒（照片感） */
function grain(c, amount, seed) {
  const g = ctx(c)
  const im = g.getImageData(0, 0, c.width, c.height)
  const d = im.data
  const r = K.rng(seed)
  for (let i = 0; i < d.length; i += 4) {
    const n = (r() - 0.5) * amount
    d[i] += n
    d[i + 1] += n
    d[i + 2] += n
  }
  g.putImageData(im, 0, 0)
}
/** 平铺用：在 (x, y) 和它绕边的几个位置都画一次 */
function wrapDraw(S, x, y, pad, fn) {
  for (const dx of [0, -S, S]) for (const dy of [0, -S, S]) {
    const px = x + dx
    const py = y + dy
    if (px < -pad || px > S + pad || py < -pad || py > S + pad) continue
    fn(px, py)
  }
}

// ── 毛色 ───────────────────────────────────────────────────────────

/**
 * 毛色：base 底色、dark / light 毛尖、muzzle 嘴套白毛、stripes 虎斑、patches 花斑、nose 鼻头、mask 重点色（暹罗）
 */
export const COATS = {
  orange: { base: '#d4813a', dark: '#94501d', light: '#f2c387', muzzle: '#f4e6d2', stripes: true, nose: '#e0868e' },
  white: { base: '#ece8e0', dark: '#bdb6aa', light: '#ffffff', muzzle: '#ffffff', nose: '#eba0a8' },
  black: { base: '#2e2a28', dark: '#121010', light: '#615852', nose: '#4a4040' },
  grey: { base: '#8a898c', dark: '#56555a', light: '#c6c5c8', muzzle: '#e8e6e2', stripes: true, nose: '#c98a92' },
  cream: { base: '#e3c49a', dark: '#b38f5c', light: '#f7e6c8', muzzle: '#f8efe2', nose: '#e8a0a2' },
  brown: { base: '#7b5a3c', dark: '#45301f', light: '#a9865f', muzzle: '#d8c6ad', stripes: true, nose: '#9a6a62' },
  calico: { base: '#efebe3', dark: '#bcb4a8', light: '#ffffff', muzzle: '#ffffff', patches: ['#d0782e', '#2a2421'], nose: '#eba0a8' },
  tux: { base: '#2c2826', dark: '#121010', light: '#5e5650', muzzle: '#f2efe9', nose: '#e7a3aa' },
  siamese: { base: '#ead8bd', dark: '#b89d78', light: '#f8efe0', mask: '#4a3326', nose: '#5a4038' },
  ginger: { base: '#e39a52', dark: '#a85f22', light: '#f8d2a0', muzzle: '#f7ead9', stripes: true, nose: '#e58f94' },
  // 老鼠 / 普通人
  mouse: { base: '#9a979a', dark: '#6a676b', light: '#cfcccf', muzzle: '#d8d4d6', nose: '#f0a0b0' },
  skin: { base: '#e2b48e', dark: '#b88866', light: '#f2d2b6', nose: '#c98a7a' }
}
export function coatOf(key) {
  return COATS[key] || COATS.orange
}

/** 毛皮：S 方的可平铺画布（len 毛长倍数、density 越小越密） */
export function paintFur(g, S, P, seed, o = {}) {
  const r = K.rng(seed * 7919 + 13)
  g.fillStyle = P.base
  g.fillRect(0, 0, S, S)
  // 大块明暗起伏
  for (let i = 0; i < 26; i++) {
    const x = r() * S
    const y = r() * S
    const rad = S * (0.08 + r() * 0.22)
    const col = r() < 0.5 ? P.dark : P.light
    wrapDraw(S, x, y, rad, (px, py) => {
      const gr = g.createRadialGradient(px, py, 0, px, py, rad)
      gr.addColorStop(0, shade(col, 0, 0.18))
      gr.addColorStop(1, shade(col, 0, 0))
      g.fillStyle = gr
      g.fillRect(px - rad, py - rad, rad * 2, rad * 2)
    })
  }
  if (P.patches) {
    P.patches.forEach((col, k) => {
      for (let i = 0; i < 4; i++) {
        const x = r() * S
        const y = r() * S
        const rad = S * (0.12 + r() * 0.16)
        wrapDraw(S, x, y, rad, (px, py) => {
          const gr = g.createRadialGradient(px, py, rad * 0.55, px, py, rad)
          gr.addColorStop(0, shade(col, 0, 0.95))
          gr.addColorStop(1, shade(col, 0, 0))
          g.fillStyle = gr
          g.beginPath()
          g.ellipse(px, py, rad, rad * (0.6 + r() * 0.5), r() * 3, 0, Math.PI * 2)
          g.fill()
        })
      }
      void k
    })
  }
  if (P.stripes && o.stripes !== false) {
    g.strokeStyle = shade(P.dark, -0.1, 0.42)
    g.lineCap = 'round'
    const n = o.stripeCount || 7
    for (let i = 0; i < n; i++) {
      const y0 = ((i + 0.3 + r() * 0.4) / n) * S
      g.lineWidth = S * (0.025 + r() * 0.03)
      g.beginPath()
      for (let x = -12; x <= S + 12; x += 6) {
        const y = y0 + Math.sin((x / S) * Math.PI * 2 + i * 1.7) * S * 0.03 + Math.sin((x / S) * Math.PI * 6 + i) * S * 0.008
        if (x === -12) g.moveTo(x, y)
        else g.lineTo(x, y)
      }
      g.stroke()
    }
  }
  // 按底下的颜色描短毛
  const img = g.getImageData(0, 0, S, S).data
  const n = Math.round((S * S) / (o.density || 13))
  const lenK = o.len || 1
  g.lineCap = 'round'
  for (let i = 0; i < n; i++) {
    const x = r() * S
    const y = r() * S
    const p = ((Math.floor(y) % S) * S + (Math.floor(x) % S)) * 4
    const v = (r() - 0.5) * 0.5
    const cr = img[p] * (1 + v)
    const cg = img[p + 1] * (1 + v)
    const cb = img[p + 2] * (1 + v)
    const len = S * (0.012 + r() * 0.022) * lenK
    const a = Math.PI / 2 + (r() - 0.5) * 0.7 + (o.flow ? o.flow(x / S, y / S) : 0)
    g.strokeStyle = rgbStr(cr, cg, cb, 0.25 + r() * 0.4)
    g.lineWidth = (S / 256) * (0.7 + r() * 1.1)
    const dx = Math.cos(a) * len
    const dy = Math.sin(a) * len
    wrapDraw(S, x, y, len, (px, py) => {
      g.beginPath()
      g.moveTo(px, py)
      g.lineTo(px + dx, py + dy)
      g.stroke()
    })
  }
}

/** 毛皮贴图（身体、后脑、手脚） */
export function furTex(coat, seed = 1) {
  return memo(`fur|${coat}|${seed}`, () => {
    const S = 256
    const c = mk(S, S)
    paintFur(ctx(c), S, coatOf(coat), seed, { stripeCount: 5 })
    grain(c, 10, seed)
    return toTex(c)
  })
}

// ── 表情包猫脸 ─────────────────────────────────────────────────────

/**
 * 表情：iris 虹膜色、pupil 瞳孔大小（< 0.6 竖瞳）、lid 上眼皮盖住多少、tilt 眼皮斜度（正 = 外眼角往下，委屈；负 = 内眼角往下，生气）、
 * look 视线、wet 泪汪汪、tears 流泪、size 眼睛大小、closed 闭眼（happy ^^ / squeeze >< ）、mouth 嘴型
 */
export const FACES = {
  cry: { zh: '哭猫', iris: '#8a6a32', pupil: 0.82, lid: 0.06, tilt: 0.35, wet: true, tears: true, size: 1.08, mouth: 'frown' },
  shock: { zh: '震惊大眼', iris: '#c8b43c', pupil: 0.34, lid: 0, size: 1.22, tall: 1.06, mouth: 'o' },
  smug: { zh: '得意', iris: '#9db23a', pupil: 0.42, lid: 0.5, tilt: -0.05, mouth: 'smile' },
  sad: { zh: '委屈', iris: '#5d8fb2', pupil: 0.86, lid: 0.16, tilt: 0.42, wet: true, size: 1.12, mouth: 'frown' },
  scream: { zh: '尖叫', closed: 'squeeze', mouth: 'scream' },
  grumpy: { zh: '臭脸', iris: '#6ea4b8', pupil: 0.44, lid: 0.44, tilt: -0.38, mouth: 'grumpy' },
  happy: { zh: '开心', closed: 'happy', mouth: 'open' },
  stare: { zh: '凝视', iris: '#2f7046', pupil: 0.96, lid: 0, size: 1.1, mouth: 'flat' },
  blep: { zh: '吐舌', iris: '#b5a542', pupil: 0.62, lid: 0.12, look: [0.35, 0], lookR: [-0.35, 0.1], mouth: 'blep' },
  side: { zh: '斜眼', iris: '#a6b43e', pupil: 0.46, lid: 0.36, tilt: 0.05, look: [0.6, 0.05], mouth: 'flat' },
  mouse: { zh: '老鼠', iris: '#140d0c', pupil: 0.98, lid: 0, size: 0.9, mouth: 'teeth', mouse: true }
}
export const FACE_KEYS = Object.keys(FACES)

function ellipse(g, x, y, rx, ry, rot = 0) {
  g.beginPath()
  g.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, Math.PI * 2)
}

function drawEye(g, S, cx, cy, r, F, P, side, seed) {
  const rr = K.rng(seed)
  g.save()
  g.translate(cx, cy)
  if (F.closed === 'happy') {
    g.strokeStyle = '#1b120e'
    g.lineWidth = r * 0.26
    g.lineCap = 'round'
    g.beginPath()
    g.arc(0, r * 0.45, r * 0.72, Math.PI * 1.17, Math.PI * 1.83)
    g.stroke()
    g.restore()
    return
  }
  if (F.closed === 'squeeze') {
    g.strokeStyle = '#1b120e'
    g.lineWidth = r * 0.24
    g.lineCap = 'round'
    g.lineJoin = 'round'
    g.beginPath()
    g.moveTo(-side * r * 0.62, -r * 0.5)
    g.lineTo(side * r * 0.45, 0)
    g.lineTo(-side * r * 0.62, r * 0.5)
    g.stroke()
    g.restore()
    return
  }
  const k = F.size || 1
  const rx = r * k
  const ry = r * k * (F.tall || 1)
  // 眼眶（深色描边 + 一点湿润的暗边）
  g.fillStyle = '#120b08'
  ellipse(g, 0, 0, rx * 1.13, ry * 1.1)
  g.fill()
  // 虹膜
  const ig = g.createRadialGradient(-rx * 0.15, -ry * 0.2, rx * 0.05, 0, 0, rx)
  ig.addColorStop(0, shade(F.iris, 0.4))
  ig.addColorStop(0.65, F.iris)
  ig.addColorStop(1, shade(F.iris, -0.5))
  g.fillStyle = ig
  ellipse(g, 0, 0, rx, ry)
  g.fill()
  // 虹膜纹路
  g.save()
  ellipse(g, 0, 0, rx, ry)
  g.clip()
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2 + rr() * 0.1
    g.strokeStyle = rr() < 0.5 ? shade(F.iris, -0.4, 0.25) : shade(F.iris, 0.5, 0.2)
    g.lineWidth = 1 + rr() * 1.5
    g.beginPath()
    g.moveTo(Math.cos(a) * rx * 0.3, Math.sin(a) * ry * 0.3)
    g.lineTo(Math.cos(a) * rx * 0.97, Math.sin(a) * ry * 0.97)
    g.stroke()
  }
  // 瞳孔
  const look = side < 0 ? F.look || [0, 0] : F.lookR || F.look || [0, 0]
  const px = look[0] * rx * 0.35
  const py = look[1] * ry * 0.35
  g.fillStyle = '#040202'
  if (F.pupil >= 0.6) ellipse(g, px, py, rx * F.pupil * 0.84, ry * F.pupil * 0.86)
  else ellipse(g, px, py, rx * F.pupil * 0.62, ry * 0.86)
  g.fill()
  // 泪汪汪：下半圈一层水光
  if (F.wet) {
    const wg = g.createLinearGradient(0, ry * 0.2, 0, ry)
    wg.addColorStop(0, 'rgba(200,225,255,0)')
    wg.addColorStop(0.7, 'rgba(210,232,255,0.38)')
    wg.addColorStop(1, 'rgba(235,245,255,0.75)')
    g.fillStyle = wg
    ellipse(g, 0, ry * 0.15, rx * 0.98, ry * 0.86)
    g.fill()
  }
  // 眼皮
  if (F.lid > 0) {
    g.save()
    g.rotate(side * (F.tilt || 0))
    const yLid = -ry * 1.15 + ry * 2.1 * F.lid
    g.fillStyle = P.base
    g.fillRect(-rx * 1.5, -ry * 1.6, rx * 3, yLid + ry * 1.6)
    g.fillStyle = shade(P.dark, -0.2, 0.9)
    g.fillRect(-rx * 1.5, yLid - ry * 0.06, rx * 3, ry * 0.12)
    g.restore()
  }
  g.restore()
  // 高光（不受眼皮剪裁之外的影响：先剪到眼睛里）
  g.save()
  g.translate(px * 0.2, py * 0.2)
  const lidCut = F.lid > 0.3 ? ry * 0.35 : 0
  g.fillStyle = 'rgba(255,255,255,0.95)'
  ellipse(g, -rx * 0.36, -ry * 0.36 + lidCut, rx * 0.26, ry * 0.2, -0.5)
  g.fill()
  g.fillStyle = 'rgba(255,255,255,0.75)'
  ellipse(g, rx * 0.32, ry * 0.3, rx * 0.1, ry * 0.08)
  g.fill()
  if (F.wet) {
    for (let i = 0; i < 4; i++) {
      g.fillStyle = `rgba(255,255,255,${0.5 + rr() * 0.4})`
      ellipse(g, (rr() - 0.5) * rx * 1.2, ry * (0.35 + rr() * 0.4), rx * (0.04 + rr() * 0.05), ry * 0.04)
      g.fill()
    }
  }
  g.restore()
  g.restore()
}

function drawTears(g, S, cx, cy, r, seed) {
  const rr = K.rng(seed)
  const x0 = cx + (rr() - 0.5) * r * 0.4
  const y0 = cy + r * 1.05
  const len = S * (0.16 + rr() * 0.08)
  const tg = g.createLinearGradient(0, y0, 0, y0 + len)
  tg.addColorStop(0, 'rgba(220,238,255,0.75)')
  tg.addColorStop(1, 'rgba(200,225,255,0.35)')
  g.strokeStyle = tg
  g.lineCap = 'round'
  g.lineWidth = S * 0.028
  g.beginPath()
  g.moveTo(x0, y0)
  g.bezierCurveTo(x0 - S * 0.01, y0 + len * 0.4, x0 + S * 0.012, y0 + len * 0.7, x0, y0 + len)
  g.stroke()
  g.strokeStyle = 'rgba(255,255,255,0.7)'
  g.lineWidth = S * 0.006
  g.stroke()
  g.fillStyle = 'rgba(225,240,255,0.8)'
  ellipse(g, x0, y0 + len + S * 0.012, S * 0.018, S * 0.024)
  g.fill()
  g.fillStyle = 'rgba(255,255,255,0.9)'
  ellipse(g, x0 - S * 0.005, y0 + len + S * 0.006, S * 0.005, S * 0.007)
  g.fill()
}

function drawNose(g, S, P, F) {
  const x = S * 0.5
  const y = S * (F.mouse ? 0.62 : 0.6)
  const w = S * (F.mouse ? 0.06 : 0.088)
  const h = S * (F.mouse ? 0.045 : 0.062)
  const ng = g.createLinearGradient(0, y - h / 2, 0, y + h / 2)
  ng.addColorStop(0, shade(P.nose, 0.25))
  ng.addColorStop(1, shade(P.nose, -0.25))
  g.fillStyle = ng
  g.beginPath()
  g.moveTo(x - w / 2, y - h / 2)
  g.quadraticCurveTo(x, y - h * 0.75, x + w / 2, y - h / 2)
  g.quadraticCurveTo(x + w * 0.3, y + h * 0.2, x, y + h / 2)
  g.quadraticCurveTo(x - w * 0.3, y + h * 0.2, x - w / 2, y - h / 2)
  g.fill()
  g.fillStyle = shade(P.nose, -0.6, 0.8)
  ellipse(g, x - w * 0.18, y + h * 0.05, w * 0.07, h * 0.12, 0.6)
  g.fill()
  ellipse(g, x + w * 0.18, y + h * 0.05, w * 0.07, h * 0.12, -0.6)
  g.fill()
  g.fillStyle = 'rgba(255,255,255,0.55)'
  ellipse(g, x - w * 0.12, y - h * 0.25, w * 0.12, h * 0.1)
  g.fill()
  return { x, y: y + h / 2 }
}

function drawMouth(g, S, F, nose) {
  const x = nose.x
  const y = nose.y
  const ink = 'rgba(40,24,20,0.9)'
  g.strokeStyle = ink
  g.lineCap = 'round'
  g.lineJoin = 'round'
  g.lineWidth = S * 0.009
  const philtrum = (len) => {
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x, y + len)
    g.stroke()
  }
  const m = F.mouth
  if (m === 'scream') {
    const cy = y + S * 0.12
    const rg = g.createRadialGradient(x, cy, S * 0.02, x, cy, S * 0.14)
    rg.addColorStop(0, '#5a0c12')
    rg.addColorStop(1, '#22050a')
    g.fillStyle = rg
    ellipse(g, x, cy, S * 0.12, S * 0.115)
    g.fill()
    g.fillStyle = '#e46a7c'
    ellipse(g, x, cy + S * 0.065, S * 0.075, S * 0.042)
    g.fill()
    g.fillStyle = '#f7f2ea'
    for (const s of [-1, 1]) {
      g.beginPath()
      g.moveTo(x + s * S * 0.085, cy - S * 0.08)
      g.lineTo(x + s * S * 0.06, cy - S * 0.085)
      g.lineTo(x + s * S * 0.07, cy - S * 0.03)
      g.fill()
    }
    g.strokeStyle = 'rgba(30,14,12,0.8)'
    ellipse(g, x, cy, S * 0.12, S * 0.115)
    g.stroke()
    return
  }
  if (m === 'open') {
    philtrum(S * 0.02)
    g.fillStyle = '#4a0d14'
    g.beginPath()
    g.moveTo(x - S * 0.075, y + S * 0.025)
    g.quadraticCurveTo(x, y + S * 0.03, x + S * 0.075, y + S * 0.025)
    g.quadraticCurveTo(x, y + S * 0.14, x - S * 0.075, y + S * 0.025)
    g.fill()
    g.fillStyle = '#e8707e'
    ellipse(g, x, y + S * 0.085, S * 0.04, S * 0.025)
    g.fill()
    return
  }
  if (m === 'o') {
    philtrum(S * 0.02)
    g.fillStyle = '#3a0a10'
    ellipse(g, x, y + S * 0.055, S * 0.028, S * 0.034)
    g.fill()
    return
  }
  if (m === 'teeth') {
    philtrum(S * 0.015)
    g.fillStyle = '#fbf6e8'
    g.fillRect(x - S * 0.026, y + S * 0.016, S * 0.024, S * 0.05)
    g.fillRect(x + S * 0.003, y + S * 0.016, S * 0.024, S * 0.05)
    g.strokeStyle = 'rgba(60,40,30,0.6)'
    g.lineWidth = S * 0.004
    g.strokeRect(x - S * 0.026, y + S * 0.016, S * 0.053, S * 0.05)
    return
  }
  philtrum(S * 0.028)
  const yy = y + S * 0.028
  g.beginPath()
  if (m === 'frown') {
    g.moveTo(x - S * 0.075, yy + S * 0.035)
    g.quadraticCurveTo(x - S * 0.035, yy - S * 0.012, x, yy)
    g.quadraticCurveTo(x + S * 0.035, yy - S * 0.012, x + S * 0.075, yy + S * 0.035)
  } else if (m === 'smile') {
    g.moveTo(x - S * 0.1, yy - S * 0.02)
    g.quadraticCurveTo(x - S * 0.05, yy + S * 0.035, x, yy)
    g.quadraticCurveTo(x + S * 0.05, yy + S * 0.035, x + S * 0.1, yy - S * 0.02)
  } else if (m === 'grumpy') {
    g.lineWidth = S * 0.013
    g.moveTo(x - S * 0.1, yy + S * 0.05)
    g.quadraticCurveTo(x, yy - S * 0.03, x + S * 0.1, yy + S * 0.05)
  } else if (m === 'flat') {
    g.moveTo(x - S * 0.05, yy + S * 0.01)
    g.lineTo(x + S * 0.05, yy + S * 0.01)
  } else {
    g.moveTo(x - S * 0.07, yy + S * 0.012)
    g.quadraticCurveTo(x - S * 0.035, yy + S * 0.03, x, yy)
    g.quadraticCurveTo(x + S * 0.035, yy + S * 0.03, x + S * 0.07, yy + S * 0.012)
  }
  g.stroke()
  if (m === 'blep') {
    g.fillStyle = '#e9707f'
    g.beginPath()
    g.moveTo(x - S * 0.022, yy + S * 0.004)
    g.lineTo(x + S * 0.022, yy + S * 0.004)
    g.quadraticCurveTo(x + S * 0.024, yy + S * 0.05, x, yy + S * 0.05)
    g.quadraticCurveTo(x - S * 0.024, yy + S * 0.05, x - S * 0.022, yy + S * 0.004)
    g.fill()
    g.strokeStyle = 'rgba(160,50,60,0.6)'
    g.lineWidth = S * 0.004
    g.beginPath()
    g.moveTo(x, yy + S * 0.01)
    g.lineTo(x, yy + S * 0.035)
    g.stroke()
  }
}

function drawWhiskers(g, S, F, seed) {
  const rr = K.rng(seed + 5)
  const y = S * (F.mouse ? 0.64 : 0.655)
  for (const s of [-1, 1]) {
    const x0 = S * 0.5 + s * S * 0.07
    g.fillStyle = 'rgba(60,40,30,0.35)'
    for (let i = 0; i < 9; i++) {
      ellipse(g, x0 + s * S * (0.005 + rr() * 0.045), y - S * 0.01 + rr() * S * 0.04, S * 0.004, S * 0.004)
      g.fill()
    }
    for (let i = 0; i < 4; i++) {
      g.strokeStyle = `rgba(255,255,255,${0.55 + rr() * 0.3})`
      g.lineWidth = S * 0.0035
      g.beginPath()
      const yy = y + (i - 1.5) * S * 0.016
      g.moveTo(x0 + s * S * 0.04, yy)
      g.quadraticCurveTo(x0 + s * S * 0.2, yy - S * 0.02 + i * S * 0.008, x0 + s * S * (0.36 + rr() * 0.06), yy + (i - 1.5) * S * 0.03)
      g.stroke()
    }
  }
}

/** 照片质感的表情包猫脸（512 方，整张就是头的正面） */
export function faceCanvas(kind, coat, seed = 1) {
  return memo(`face|${kind}|${coat}|${seed}`, () => {
    const F = FACES[kind] || FACES.cry
    const P = coatOf(F.mouse ? 'mouse' : coat)
    const S = 512
    const c = mk(S, S)
    const g = ctx(c)
    // 毛：从中间往外长（脸上的毛是放射的）
    paintFur(g, S, P, seed, { len: 1.5, density: 9, stripes: false, flow: (u, v) => Math.atan2(v - 0.55, u - 0.5) - Math.PI / 2 })
    // 额头 M 纹 / 脸颊条纹
    if (P.stripes) {
      g.strokeStyle = shade(P.dark, -0.15, 0.5)
      g.lineCap = 'round'
      g.lineWidth = S * 0.022
      for (const dx of [-0.07, 0, 0.07]) {
        g.beginPath()
        g.moveTo(S * (0.5 + dx), S * 0.08)
        g.quadraticCurveTo(S * (0.5 + dx * 1.3), S * 0.18, S * (0.5 + dx * 0.6), S * 0.27)
        g.stroke()
      }
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
        g.beginPath()
        g.moveTo(S * (0.5 + s * 0.48), S * (0.5 + i * 0.07))
        g.quadraticCurveTo(S * (0.5 + s * 0.38), S * (0.52 + i * 0.07), S * (0.5 + s * 0.3), S * (0.5 + i * 0.075))
        g.stroke()
      }
    }
    // 暹罗的深色脸 / 嘴套白毛
    if (P.mask) {
      const mg = g.createRadialGradient(S * 0.5, S * 0.62, S * 0.05, S * 0.5, S * 0.6, S * 0.36)
      mg.addColorStop(0, shade(P.mask, 0, 0.95))
      mg.addColorStop(1, shade(P.mask, 0, 0))
      g.fillStyle = mg
      g.fillRect(0, 0, S, S)
    }
    if (P.muzzle) {
      for (const [x, y, rx, ry] of [[0.43, 0.67, 0.13, 0.1], [0.57, 0.67, 0.13, 0.1], [0.5, 0.76, 0.12, 0.08], [0.5, 0.56, 0.05, 0.12]]) {
        const mg = g.createRadialGradient(S * x, S * y, 0, S * x, S * y, S * Math.max(rx, ry))
        mg.addColorStop(0, shade(P.muzzle, 0, 0.92))
        mg.addColorStop(0.7, shade(P.muzzle, 0, 0.6))
        mg.addColorStop(1, shade(P.muzzle, 0, 0))
        g.fillStyle = mg
        ellipse(g, S * x, S * y, S * rx * 1.25, S * ry * 1.25)
        g.fill()
      }
    }
    // 立体感：上方受光、四周压暗
    const lg = g.createRadialGradient(S * 0.42, S * 0.35, S * 0.1, S * 0.5, S * 0.55, S * 0.75)
    lg.addColorStop(0, 'rgba(255,248,235,0.16)')
    lg.addColorStop(0.55, 'rgba(0,0,0,0)')
    lg.addColorStop(1, 'rgba(0,0,0,0.42)')
    g.fillStyle = lg
    g.fillRect(0, 0, S, S)
    // 眼窝阴影
    for (const s of [-1, 1]) {
      const eg = g.createRadialGradient(S * (0.5 + s * 0.18), S * 0.45, S * 0.05, S * (0.5 + s * 0.18), S * 0.45, S * 0.17)
      eg.addColorStop(0, 'rgba(30,18,10,0.25)')
      eg.addColorStop(1, 'rgba(30,18,10,0)')
      g.fillStyle = eg
      g.fillRect(0, 0, S, S)
    }
    const r = S * (F.mouse ? 0.085 : 0.098)
    const ex = F.mouse ? 0.17 : 0.18
    drawEye(g, S, S * (0.5 - ex), S * 0.45, r, F, P, -1, seed * 3 + 1)
    drawEye(g, S, S * (0.5 + ex), S * 0.45, r, F, P, 1, seed * 3 + 2)
    if (F.tears) {
      drawTears(g, S, S * (0.5 - ex), S * 0.45, r * (F.size || 1), seed + 11)
      drawTears(g, S, S * (0.5 + ex), S * 0.45, r * (F.size || 1), seed + 12)
    }
    const nose = drawNose(g, S, P, F)
    drawMouth(g, S, F, nose)
    drawWhiskers(g, S, F, seed)
    // 照片感：轻微柔焦 + 颗粒 + 一点暖色
    const copy = mk(S, S)
    ctx(copy).drawImage(c, 0, 0)
    g.save()
    g.filter = 'blur(1.1px)'
    g.drawImage(copy, 0, 0)
    g.restore()
    g.fillStyle = 'rgba(255,200,140,0.05)'
    g.fillRect(0, 0, S, S)
    grain(c, 14, seed + 3)
    return c
  })
}

/** 用户自己的照片当脸：按 focus 裁满 512 方 */
export function photoFaceCanvas(img, key, focus) {
  return memo(`photo|${key}`, () => {
    const S = 512
    const c = mk(S, S)
    const g = ctx(c)
    K.drawCover(g, img, 0, 0, S, S, focus || [0.5, 0.42])
    return c
  })
}

/** 耳朵卡片（三角形：外面毛色、里面粉色） */
export function earCanvas(coat, seed = 1, inner = '#e7a1ab') {
  return memo(`ear|${coat}|${seed}|${inner}`, () => {
    const S = 128
    const c = mk(S, S)
    const g = ctx(c)
    const P = coatOf(coat)
    const fur = mk(S, S)
    paintFur(ctx(fur), S, P, seed + 40, { stripes: false, density: 8 })
    g.save()
    g.beginPath()
    g.moveTo(2, S - 2)
    g.lineTo(S / 2, 2)
    g.lineTo(S - 2, S - 2)
    g.closePath()
    g.clip()
    g.drawImage(fur, 0, 0)
    const ig = g.createLinearGradient(0, S * 0.25, 0, S)
    ig.addColorStop(0, shade(inner, -0.15))
    ig.addColorStop(1, shade(inner, 0.2))
    g.fillStyle = ig
    g.beginPath()
    g.moveTo(S * 0.2, S * 0.96)
    g.lineTo(S * 0.5, S * 0.22)
    g.lineTo(S * 0.8, S * 0.96)
    g.closePath()
    g.fill()
    const rr = K.rng(seed + 9)
    g.strokeStyle = 'rgba(255,250,245,0.55)'
    g.lineWidth = 1
    for (let i = 0; i < 70; i++) {
      const s = rr() < 0.5 ? -1 : 1
      const y = S * (0.35 + rr() * 0.6)
      const x = S * 0.5 + s * (y / S - 0.2) * S * 0.38
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x - s * S * (0.06 + rr() * 0.1), y - S * (0.03 + rr() * 0.05))
      g.stroke()
    }
    const sg = g.createLinearGradient(0, 0, 0, S)
    sg.addColorStop(0, 'rgba(0,0,0,0)')
    sg.addColorStop(1, 'rgba(0,0,0,0.25)')
    g.fillStyle = sg
    g.fillRect(0, 0, S, S)
    g.restore()
    return toTex(c)
  })
}

// ── 场景贴图 ───────────────────────────────────────────────────────

/** 砖墙（16 行，每行 8 块错缝） */
export function brickTex(base = '#8a3f2c', mortar = '#a8998a', seed = 1) {
  return memo(`brick|${base}|${mortar}|${seed}`, () => {
    const S = 512
    const c = mk(S, S)
    const g = ctx(c)
    const r = K.rng(seed)
    g.fillStyle = mortar
    g.fillRect(0, 0, S, S)
    const rows = 16
    const bh = S / rows
    const bw = S / 8
    for (let j = 0; j < rows; j++) {
      const off = j % 2 ? bw / 2 : 0
      for (let i = -1; i < 9; i++) {
        const x = i * bw + off
        const v = (r() - 0.5) * 0.35
        g.fillStyle = v > 0 ? shade(base, v * 0.8) : shade(base, v)
        g.fillRect(x + 2, j * bh + 2, bw - 4, bh - 4)
        for (let k = 0; k < 14; k++) {
          g.fillStyle = shade(base, (r() - 0.5) * 0.6, 0.35)
          g.fillRect(x + 2 + r() * (bw - 8), j * bh + 2 + r() * (bh - 6), 2 + r() * 5, 1 + r() * 3)
        }
      }
    }
    const gr = g.createLinearGradient(0, 0, 0, S)
    gr.addColorStop(0, 'rgba(0,0,0,0.1)')
    gr.addColorStop(1, 'rgba(20,10,5,0.25)')
    g.fillStyle = gr
    g.fillRect(0, 0, S, S)
    grain(c, 18, seed)
    return toTex(c, { repeat: [1, 1] })
  })
}

/** 草地（短草叶，平铺） */
export function grassTex(base = '#3f7a2a', seed = 1, dry = 0) {
  return memo(`grass|${base}|${seed}|${dry}`, () => {
    const S = 512
    const c = mk(S, S)
    const g = ctx(c)
    const r = K.rng(seed)
    g.fillStyle = base
    g.fillRect(0, 0, S, S)
    for (let i = 0; i < 40; i++) {
      const x = r() * S
      const y = r() * S
      const rad = S * (0.06 + r() * 0.15)
      wrapDraw(S, x, y, rad, (px, py) => {
        const gr = g.createRadialGradient(px, py, 0, px, py, rad)
        gr.addColorStop(0, shade(base, (r() - 0.5) * 0.5, 0.3))
        gr.addColorStop(1, shade(base, 0, 0))
        g.fillStyle = gr
        g.fillRect(px - rad, py - rad, rad * 2, rad * 2)
      })
    }
    g.lineCap = 'round'
    for (let i = 0; i < 9000; i++) {
      const x = r() * S
      const y = r() * S
      const len = 4 + r() * 10
      const a = -Math.PI / 2 + (r() - 0.5) * 0.9
      const v = (r() - 0.45) * 0.8
      g.strokeStyle = dry && r() < dry ? shade('#b8a160', v * 0.5, 0.7) : shade(base, v, 0.7)
      g.lineWidth = 1 + r() * 1.3
      wrapDraw(S, x, y, len, (px, py) => {
        g.beginPath()
        g.moveTo(px, py)
        g.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len)
        g.stroke()
      })
    }
    return toTex(c, { repeat: [1, 1] })
  })
}

/** 方地砖 / 瓷砖（n×n 块） */
export function tileTex(base = '#8c8a86', gap = '#4a4844', n = 4, seed = 1, gloss = false) {
  return memo(`tile|${base}|${gap}|${n}|${seed}|${gloss}`, () => {
    const S = 512
    const c = mk(S, S)
    const g = ctx(c)
    const r = K.rng(seed)
    g.fillStyle = gap
    g.fillRect(0, 0, S, S)
    const s = S / n
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      g.fillStyle = shade(base, (r() - 0.5) * 0.18)
      g.fillRect(i * s + 2, j * s + 2, s - 4, s - 4)
      for (let k = 0; k < 40; k++) {
        g.fillStyle = shade(base, (r() - 0.5) * 0.5, 0.25)
        g.fillRect(i * s + 3 + r() * (s - 8), j * s + 3 + r() * (s - 8), 1 + r() * 4, 1 + r() * 4)
      }
      if (gloss) {
        const gg = g.createLinearGradient(i * s, j * s, i * s + s, j * s + s)
        gg.addColorStop(0, 'rgba(255,255,255,0.18)')
        gg.addColorStop(0.5, 'rgba(255,255,255,0)')
        g.fillStyle = gg
        g.fillRect(i * s + 2, j * s + 2, s - 4, s - 4)
      }
    }
    grain(c, 12, seed)
    return toTex(c, { repeat: [1, 1] })
  })
}

/** 木板（竖条，带木纹和缝） */
export function plankTex(base = '#7a5534', seed = 1, boards = 6) {
  return memo(`plank|${base}|${seed}|${boards}`, () => {
    const S = 512
    const c = mk(S, S)
    const g = ctx(c)
    const r = K.rng(seed)
    const w = S / boards
    for (let i = 0; i < boards; i++) {
      const col = shade(base, (r() - 0.5) * 0.3)
      g.fillStyle = col
      g.fillRect(i * w, 0, w, S)
      for (let k = 0; k < 26; k++) {
        g.strokeStyle = shade(base, -0.35 + r() * 0.2, 0.35)
        g.lineWidth = 1 + r() * 1.5
        const x0 = i * w + r() * w
        g.beginPath()
        for (let y = 0; y <= S; y += 16) {
          const x = x0 + Math.sin(y * 0.02 + k) * 3 + Math.sin(y * 0.005 + i) * 5
          if (y === 0) g.moveTo(x, y)
          else g.lineTo(x, y)
        }
        g.stroke()
      }
      g.fillStyle = 'rgba(15,8,4,0.85)'
      g.fillRect(i * w, 0, 3, S)
      if (r() < 0.6) {
        g.fillStyle = shade(base, -0.5, 0.7)
        ellipse(g, i * w + w * (0.3 + r() * 0.4), r() * S, 4 + r() * 5, 7 + r() * 6)
        g.fill()
      }
    }
    grain(c, 16, seed)
    return toTex(c, { repeat: [1, 1] })
  })
}

/** 锈铁 */
export function rustTex(seed = 1) {
  return memo(`rust|${seed}`, () => {
    const S = 256
    const c = mk(S, S)
    const g = ctx(c)
    const im = g.createImageData(S, S)
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const n = fbm((x / S) * 6, (y / S) * 6, seed, 4, 6)
      const m = fbm((x / S) * 18, (y / S) * 18, seed + 5, 3, 18)
      const k = (y * S + x) * 4
      const a = K.clamp01((n - 0.35) * 2.2)
      im.data[k] = K.lerp(70, 182, a) * (0.8 + m * 0.4)
      im.data[k + 1] = K.lerp(36, 88, a) * (0.8 + m * 0.4)
      im.data[k + 2] = K.lerp(22, 38, a) * (0.8 + m * 0.4)
      im.data[k + 3] = 255
    }
    g.putImageData(im, 0, 0)
    return toTex(c, { repeat: [1, 1] })
  })
}

/** 天鹅绒幕布（竖向褶皱的明暗） */
export function velvetTex(base = '#a3101c', seed = 1) {
  return memo(`velvet|${base}|${seed}`, () => {
    const S = 512
    const c = mk(S, S)
    const g = ctx(c)
    const gr = g.createLinearGradient(0, 0, S, 0)
    const folds = 8
    for (let i = 0; i <= folds * 4; i++) {
      const k = i / (folds * 4)
      const v = Math.cos(k * folds * Math.PI * 2)
      gr.addColorStop(k, shade(base, v > 0 ? v * 0.22 : v * 0.6))
    }
    g.fillStyle = gr
    g.fillRect(0, 0, S, S)
    grain(c, 22, seed)
    const vg = g.createLinearGradient(0, 0, 0, S)
    vg.addColorStop(0, 'rgba(0,0,0,0.35)')
    vg.addColorStop(0.3, 'rgba(0,0,0,0)')
    vg.addColorStop(1, 'rgba(0,0,0,0.2)')
    g.fillStyle = vg
    g.fillRect(0, 0, S, S)
    return toTex(c, { repeat: [1, 1] })
  })
}

/** 柏油路面（沿 v 方向是路的走向）：lines = 'country' 白边 + 黄色中线虚线 / 'highway' 黄色双实线 / 'none' */
export function roadTex(lines = 'country', seed = 1) {
  return memo(`road|${lines}|${seed}`, () => {
    const W = 256
    const Hh = 512
    const c = mk(W, Hh)
    const g = ctx(c)
    const r = K.rng(seed)
    g.fillStyle = '#3a3a3c'
    g.fillRect(0, 0, W, Hh)
    for (let i = 0; i < 5000; i++) {
      g.fillStyle = shade('#3a3a3c', (r() - 0.5) * 0.7, 0.6)
      g.fillRect(r() * W, r() * Hh, 1 + r() * 2, 1 + r() * 2)
    }
    for (let i = 0; i < 6; i++) {
      g.fillStyle = 'rgba(0,0,0,0.12)'
      ellipse(g, r() * W, r() * Hh, 10 + r() * 30, 20 + r() * 60)
      g.fill()
    }
    if (lines === 'country') {
      g.fillStyle = 'rgba(235,232,220,0.85)'
      g.fillRect(10, 0, 6, Hh)
      g.fillRect(W - 16, 0, 6, Hh)
      g.fillStyle = 'rgba(230,190,40,0.9)'
      g.fillRect(W / 2 - 3, 0, 6, Hh * 0.5)
    } else if (lines === 'highway') {
      g.fillStyle = 'rgba(240,200,40,0.95)'
      g.fillRect(W / 2 - 10, 0, 6, Hh)
      g.fillRect(W / 2 + 4, 0, 6, Hh)
      g.fillStyle = 'rgba(235,232,220,0.7)'
      g.fillRect(6, 0, 5, Hh)
      g.fillRect(W - 11, 0, 5, Hh)
    } else if (lines === 'stripes') {
      for (let i = 0; i < 8; i++) {
        g.fillStyle = i % 2 ? 'rgba(160,160,165,0.9)' : 'rgba(90,90,96,0.9)'
        g.fillRect(0, (i * Hh) / 8, W, Hh / 8)
      }
    }
    return toTex(c, { repeat: [1, 1] })
  })
}

/** 水面（泳池的焦散网 / 海面的条纹） */
export function waterTex(kind = 'pool', seed = 1) {
  return memo(`water|${kind}|${seed}`, () => {
    const S = 512
    const c = mk(S, S)
    const g = ctx(c)
    const r = K.rng(seed)
    if (kind === 'pool') {
      g.fillStyle = '#1f86c8'
      g.fillRect(0, 0, S, S)
      g.strokeStyle = 'rgba(190,240,255,0.55)'
      g.lineCap = 'round'
      for (let i = 0; i < 70; i++) {
        g.lineWidth = 1.5 + r() * 3
        const x = r() * S
        const y = r() * S
        wrapDraw(S, x, y, 60, (px, py) => {
          g.beginPath()
          g.moveTo(px, py)
          g.bezierCurveTo(px + (r() - 0.5) * 80, py + (r() - 0.5) * 80, px + (r() - 0.5) * 80, py + (r() - 0.5) * 80, px + (r() - 0.5) * 90, py + (r() - 0.5) * 90)
          g.stroke()
        })
      }
    } else {
      g.fillStyle = '#3c4a58'
      g.fillRect(0, 0, S, S)
      for (let i = 0; i < 900; i++) {
        g.fillStyle = shade('#3c4a58', (r() - 0.4) * 0.8, 0.5)
        g.fillRect(r() * S, r() * S, 10 + r() * 50, 1 + r() * 2)
      }
    }
    return toTex(c, { repeat: [1, 1] })
  })
}

/** 火焰序列帧：8 帧横排（每帧 128×256，白黄芯 → 橙 → 红，透明底），按帧号换 UV */
export function flameAtlas(seed = 1) {
  return memo(`flame|${seed}`, () => {
    const FW = 128
    const FH = 256
    const N = 8
    const c = mk(FW * N, FH)
    const g = ctx(c)
    for (let f = 0; f < N; f++) {
      const ox = f * FW
      g.save()
      g.beginPath()
      g.rect(ox, 0, FW, FH)
      g.clip()
      g.globalCompositeOperation = 'lighter'
      const blobs = 16
      for (let i = 0; i < blobs; i++) {
        const k = i / (blobs - 1)
        const wob = (vnoise(f * 0.9 + i * 0.37, i * 0.21, seed) - 0.5) * FW * 0.5 * k
        const x = ox + FW / 2 + wob
        const y = FH * (0.92 - k * 0.78)
        const rad = FW * (0.42 - k * 0.3) * (0.8 + vnoise(i, f, seed + 3) * 0.5)
        const gr = g.createRadialGradient(x, y, 0, x, y, rad)
        const hot = 1 - k
        gr.addColorStop(0, `rgba(255,${Math.round(150 + hot * 100)},${Math.round(40 + hot * 140)},${0.22 + hot * 0.3})`)
        gr.addColorStop(0.5, `rgba(255,${Math.round(70 + hot * 60)},10,${0.16 + hot * 0.12})`)
        gr.addColorStop(1, 'rgba(200,30,0,0)')
        g.fillStyle = gr
        g.fillRect(x - rad, y - rad, rad * 2, rad * 2)
      }
      // 白热的芯
      const cg = g.createRadialGradient(ox + FW / 2, FH * 0.86, 0, ox + FW / 2, FH * 0.8, FW * 0.3)
      cg.addColorStop(0, 'rgba(255,250,220,0.55)')
      cg.addColorStop(1, 'rgba(255,220,120,0)')
      g.fillStyle = cg
      g.fillRect(ox, FH * 0.5, FW, FH * 0.5)
      g.restore()
    }
    const t = toTex(c)
    t.wrapS = THREE.ClampToEdgeWrapping
    return { tex: t, frames: N }
  })
}

/** 径向光晕（白色，材质里染色） */
export function glowTex(soft = 1) {
  return memo(`glow|${soft}`, () => {
    const S = 256
    const c = mk(S, S)
    const g = ctx(c)
    const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2)
    gr.addColorStop(0, 'rgba(255,255,255,1)')
    gr.addColorStop(0.18 * soft, 'rgba(255,255,255,0.65)')
    gr.addColorStop(0.5, 'rgba(255,255,255,0.18)')
    gr.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = gr
    g.fillRect(0, 0, S, S)
    return toTex(c)
  })
}

/** 竖向渐变（天空 / 背景）：stops = [[0..1, '#hex'], …]，0 = 顶 */
export function gradTex(stops) {
  return memo(`grad|${JSON.stringify(stops)}`, () => {
    const c = mk(8, 512)
    const g = ctx(c)
    const gr = g.createLinearGradient(0, 0, 0, 512)
    for (const [k, col] of stops) gr.addColorStop(K.clamp01(k), col)
    g.fillStyle = gr
    g.fillRect(0, 0, 8, 512)
    const t = toTex(c, { clamp: true })
    return t
  })
}

/** 一团云（透明底） */
export function cloudTex(seed = 1, tone = '#ffffff') {
  return memo(`cloud|${seed}|${tone}`, () => {
    const W = 512
    const Hh = 256
    const c = mk(W, Hh)
    const g = ctx(c)
    const r = K.rng(seed)
    for (let i = 0; i < 26; i++) {
      const x = W * (0.15 + r() * 0.7)
      const y = Hh * (0.45 + (r() - 0.5) * 0.35)
      const rad = Hh * (0.15 + r() * 0.3)
      const gr = g.createRadialGradient(x, y - rad * 0.2, 0, x, y, rad)
      gr.addColorStop(0, shade(tone, 0, 0.55))
      gr.addColorStop(0.6, shade(tone, -0.05, 0.3))
      gr.addColorStop(1, shade(tone, -0.1, 0))
      g.fillStyle = gr
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2)
    }
    return toTex(c)
  })
}

/** 星云（中间蓝紫星空 + 一圈橙红火焰环） */
export function nebulaTex(seed = 1) {
  return memo(`nebula|${seed}`, () => {
    const S = 512
    const c = mk(S * 2, S)
    const g = ctx(c)
    const im = g.createImageData(S * 2, S)
    for (let y = 0; y < S; y++) for (let x = 0; x < S * 2; x++) {
      const u = x / (S * 2)
      const v = y / S
      // 等距柱状投影：环在 u≈0.5, v≈0.5 附近
      const dx = (u - 0.5) * 2.4
      const dy = (v - 0.5) * 1.6
      const d = Math.sqrt(dx * dx + dy * dy)
      const n = fbm(u * 8, v * 4, seed, 5, 8)
      const n2 = fbm(u * 16 + 3, v * 8, seed + 9, 4, 16)
      const ring = Math.exp(-Math.pow((d - 0.42 - (n - 0.5) * 0.25) / 0.13, 2)) * (0.6 + n2 * 0.8)
      const core = Math.exp(-Math.pow(d / 0.32, 2)) * (0.4 + n * 0.8)
      const haze = Math.pow(n, 3) * 0.6
      const k = (y * S * 2 + x) * 4
      im.data[k] = K.clamp(ring * 255 * 1.1 + core * 60 + haze * 70, 0, 255)
      im.data[k + 1] = K.clamp(ring * 110 + core * 90 + haze * 40, 0, 255)
      im.data[k + 2] = K.clamp(ring * 40 + core * 230 + haze * 110, 0, 255)
      im.data[k + 3] = 255
    }
    g.putImageData(im, 0, 0)
    const r = K.rng(seed + 1)
    for (let i = 0; i < 900; i++) {
      const a = 0.3 + r() * 0.7
      g.fillStyle = `rgba(255,255,255,${a})`
      const s = r() < 0.05 ? 2 : 1
      g.fillRect(r() * S * 2, r() * S, s, s)
    }
    return toTex(c)
  })
}

/** 地球（等距柱状：海、大陆、冰盖、云） */
export function earthTex(seed = 3) {
  return memo(`earth|${seed}`, () => {
    const W = 512
    const Hh = 256
    const c = mk(W, Hh)
    const g = ctx(c)
    const im = g.createImageData(W, Hh)
    for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
      const u = x / W
      const v = y / Hh
      const lat = Math.abs(v - 0.5) * 2
      const n = fbm(u * 6, v * 3, seed, 5, 6)
      const cl = fbm(u * 12 + 5, v * 6, seed + 7, 4, 12)
      const land = n > 0.53
      let R = 20
      let G = 60
      let B = 140
      if (land) {
        const dry = fbm(u * 10, v * 5, seed + 3, 3, 10)
        R = K.lerp(60, 160, dry)
        G = K.lerp(110, 130, dry)
        B = K.lerp(50, 80, dry)
      } else {
        const deep = K.clamp01((0.53 - n) * 4)
        R = K.lerp(40, 10, deep)
        G = K.lerp(100, 40, deep)
        B = K.lerp(170, 110, deep)
      }
      if (lat > 0.82) {
        R = G = B = 235
      }
      const cloud = K.clamp01((cl - 0.55) * 3)
      const k = (y * W + x) * 4
      im.data[k] = K.lerp(R, 245, cloud)
      im.data[k + 1] = K.lerp(G, 248, cloud)
      im.data[k + 2] = K.lerp(B, 252, cloud)
      im.data[k + 3] = 255
    }
    g.putImageData(im, 0, 0)
    return toTex(c)
  })
}

/** 月亮（圆盘 + 环形山，透明底） */
export function moonTex(seed = 1) {
  return memo(`moon|${seed}`, () => {
    const S = 256
    const c = mk(S, S)
    const g = ctx(c)
    const r = K.rng(seed)
    const R0 = S * 0.44
    g.save()
    ellipse(g, S / 2, S / 2, R0, R0)
    g.clip()
    const gr = g.createRadialGradient(S * 0.42, S * 0.42, 0, S / 2, S / 2, R0)
    gr.addColorStop(0, '#fffbe8')
    gr.addColorStop(1, '#d9d2b8')
    g.fillStyle = gr
    g.fillRect(0, 0, S, S)
    for (let i = 0; i < 22; i++) {
      g.fillStyle = `rgba(150,140,115,${0.15 + r() * 0.25})`
      ellipse(g, S / 2 + (r() - 0.5) * R0 * 1.6, S / 2 + (r() - 0.5) * R0 * 1.6, 4 + r() * 22, 4 + r() * 18)
      g.fill()
    }
    g.restore()
    return toTex(c)
  })
}

/** 铁丝网（菱形格，透明底，平铺） */
export function chainTex() {
  return memo('chain', () => {
    const S = 128
    const c = mk(S, S)
    const g = ctx(c)
    g.strokeStyle = 'rgba(190,195,200,0.95)'
    g.lineWidth = 3
    for (const k of [-1, 0, 1]) {
      g.beginPath()
      g.moveTo(k * S, 0)
      g.lineTo(k * S + S, S)
      g.stroke()
      g.beginPath()
      g.moveTo(k * S + S, 0)
      g.lineTo(k * S, S)
      g.stroke()
    }
    return toTex(c, { repeat: [1, 1] })
  })
}

/** 羽毛（透明底；color 根部色、tip 梢部色） */
export function featherTex(color = '#ffffff', tip = '#e8e8e8') {
  return memo(`feather|${color}|${tip}`, () => {
    const W = 64
    const Hh = 256
    const c = mk(W, Hh)
    const g = ctx(c)
    const gr = g.createLinearGradient(0, Hh, 0, 0)
    gr.addColorStop(0, color)
    gr.addColorStop(1, tip)
    g.strokeStyle = gr
    g.lineWidth = 1.4
    for (let y = 16; y < Hh - 6; y += 3) {
      const w = Math.sin((y / Hh) * Math.PI) * W * 0.46
      for (const s of [-1, 1]) {
        g.beginPath()
        g.moveTo(W / 2, y)
        g.quadraticCurveTo(W / 2 + s * w * 0.6, y - 4, W / 2 + s * w, y - 12)
        g.stroke()
      }
    }
    g.strokeStyle = shade(color, -0.3)
    g.lineWidth = 2.5
    g.beginPath()
    g.moveTo(W / 2, Hh)
    g.lineTo(W / 2, 8)
    g.stroke()
    return toTex(c)
  })
}

/** 头发（竖向发丝；split = 左黑右金） */
export function hairTex(color = '#1a1412', split = '') {
  return memo(`hair|${color}|${split}`, () => {
    const S = 256
    const c = mk(S, S)
    const g = ctx(c)
    const r = K.rng(77)
    g.fillStyle = color
    g.fillRect(0, 0, S, S)
    if (split) {
      g.fillStyle = split
      g.fillRect(S / 2, 0, S / 2, S)
    }
    for (let i = 0; i < 1600; i++) {
      const x = r() * S
      const base = split && x > S / 2 ? split : color
      g.strokeStyle = shade(base, (r() - 0.45) * 0.7, 0.5)
      g.lineWidth = 0.8 + r()
      g.beginPath()
      g.moveTo(x, 0)
      g.quadraticCurveTo(x + (r() - 0.5) * 12, S / 2, x + (r() - 0.5) * 8, S)
      g.stroke()
    }
    return toTex(c, { repeat: [1, 1] })
  })
}

/** 毛线针织（V 字针脚） */
export function knitTex(color = '#1c1c1e') {
  return memo(`knit|${color}`, () => {
    const S = 128
    const c = mk(S, S)
    const g = ctx(c)
    g.fillStyle = shade(color, -0.3)
    g.fillRect(0, 0, S, S)
    for (let y = 0; y < S; y += 8) for (let x = 0; x < S; x += 8) {
      g.fillStyle = shade(color, ((x * 7 + y * 3) % 5) * 0.03)
      g.beginPath()
      g.ellipse(x + 2.5, y + 4, 2.2, 4.2, 0.5, 0, Math.PI * 2)
      g.fill()
      g.beginPath()
      g.ellipse(x + 5.5, y + 4, 2.2, 4.2, -0.5, 0, Math.PI * 2)
      g.fill()
    }
    return toTex(c, { repeat: [1, 1] })
  })
}

/** 斑点（蘑菇帽：红底白点） */
export function spotTex(base = '#c8231c', dot = '#f5efe4') {
  return memo(`spot|${base}|${dot}`, () => {
    const S = 256
    const c = mk(S, S)
    const g = ctx(c)
    const r = K.rng(5)
    g.fillStyle = base
    g.fillRect(0, 0, S, S)
    for (let i = 0; i < 14; i++) {
      g.fillStyle = dot
      ellipse(g, r() * S, r() * S, 10 + r() * 16, 9 + r() * 14)
      g.fill()
    }
    grain(c, 14, 4)
    return toTex(c, { repeat: [1, 1] })
  })
}

/** 草编（草帽） */
export function strawTex() {
  return memo('straw', () => {
    const S = 128
    const c = mk(S, S)
    const g = ctx(c)
    g.fillStyle = '#c9a457'
    g.fillRect(0, 0, S, S)
    for (let y = 0; y < S; y += 8) for (let x = 0; x < S; x += 8) {
      const odd = ((x + y) / 8) % 2
      g.fillStyle = odd ? '#e0bf72' : '#b18a3e'
      g.fillRect(x + 1, y + 1, odd ? 7 : 6, odd ? 6 : 7)
    }
    return toTex(c, { repeat: [1, 1] })
  })
}

/** 斜纹布（牛仔 / 帽子；color 底色） */
export function twillTex(color = '#3b5a8a') {
  return memo(`twill|${color}`, () => {
    const S = 128
    const c = mk(S, S)
    const g = ctx(c)
    g.fillStyle = color
    g.fillRect(0, 0, S, S)
    g.strokeStyle = shade(color, 0.18, 0.6)
    g.lineWidth = 1.2
    for (let k = -S; k < S * 2; k += 4) {
      g.beginPath()
      g.moveTo(k, 0)
      g.lineTo(k + S, S)
      g.stroke()
    }
    grain(c, 16, 2)
    return toTex(c, { repeat: [1, 1] })
  })
}

/** 玫瑰花头（一圈圈花瓣） */
export function roseTex(color = '#c4101e') {
  return memo(`rose|${color}`, () => {
    const S = 128
    const c = mk(S, S)
    const g = ctx(c)
    g.fillStyle = shade(color, -0.3)
    g.fillRect(0, 0, S, S)
    for (let i = 0; i < 9; i++) {
      const rad = S * (0.5 - i * 0.05)
      g.strokeStyle = shade(color, -0.55, 0.8)
      g.fillStyle = shade(color, (i % 2 ? 0.08 : -0.12) + i * 0.02)
      g.lineWidth = 2
      g.beginPath()
      g.arc(S / 2 + (i % 3) * 2, S / 2 - (i % 2) * 2, rad, i * 0.7, i * 0.7 + Math.PI * 1.6)
      g.fill()
      g.stroke()
    }
    return toTex(c)
  })
}

/** 小花（透明底：白 / 黄 / 粉花瓣 + 黄芯） */
export function flowerTex(petal = '#ffffff', center = '#f2c21c') {
  return memo(`flower|${petal}|${center}`, () => {
    const S = 64
    const c = mk(S, S)
    const g = ctx(c)
    g.fillStyle = petal
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2
      ellipse(g, S / 2 + Math.cos(a) * S * 0.22, S / 2 + Math.sin(a) * S * 0.22, S * 0.17, S * 0.1, a)
      g.fill()
    }
    g.fillStyle = center
    ellipse(g, S / 2, S / 2, S * 0.12, S * 0.12)
    g.fill()
    return toTex(c)
  })
}

/** 轮胎胎面 */
export function tireTex() {
  return memo('tire', () => {
    const S = 128
    const c = mk(S, S)
    const g = ctx(c)
    g.fillStyle = '#19191a'
    g.fillRect(0, 0, S, S)
    g.fillStyle = '#2c2c2e'
    for (let y = 0; y < S; y += 10) {
      g.fillRect(0, y, S * 0.45, 4)
      g.fillRect(S * 0.55, y + 5, S * 0.45, 4)
    }
    return toTex(c, { repeat: [4, 1] })
  })
}

/** 楼房窗户（亮灯的暖黄 / 黑窗，自发光贴图用） */
export function windowTex(cols = 8, rows = 4, lit = 0.6, warm = '#ffd27a', seed = 1, frame = '#d8d2c6') {
  return memo(`win|${cols}|${rows}|${lit}|${warm}|${seed}|${frame}`, () => {
    const W = 512
    const Hh = 256
    const c = mk(W, Hh)
    const g = ctx(c)
    const r = K.rng(seed)
    g.fillStyle = frame
    g.fillRect(0, 0, W, Hh)
    const cw = W / cols
    const ch = Hh / rows
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const on = r() < lit
      g.fillStyle = on ? shade(warm, (r() - 0.5) * 0.3) : '#1a2230'
      g.fillRect(i * cw + cw * 0.18, j * ch + ch * 0.18, cw * 0.64, ch * 0.64)
      if (on) {
        g.fillStyle = 'rgba(255,255,255,0.25)'
        g.fillRect(i * cw + cw * 0.18, j * ch + ch * 0.18, cw * 0.3, ch * 0.64)
      }
    }
    return toTex(c)
  })
}

/** 只有亮窗的自发光层（其余黑） */
export function windowGlowTex(cols = 8, rows = 4, lit = 0.6, warm = '#ffd27a', seed = 1) {
  return memo(`wing|${cols}|${rows}|${lit}|${warm}|${seed}`, () => {
    const W = 512
    const Hh = 256
    const c = mk(W, Hh)
    const g = ctx(c)
    const r = K.rng(seed)
    g.fillStyle = '#000'
    g.fillRect(0, 0, W, Hh)
    const cw = W / cols
    const ch = Hh / rows
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const on = r() < lit
      if (on) {
        g.fillStyle = shade(warm, (r() - 0.5) * 0.3)
        g.fillRect(i * cw + cw * 0.18, j * ch + ch * 0.18, cw * 0.64, ch * 0.64)
      }
    }
    return toTex(c)
  })
}

/** 告示牌（白底黑字，几行小字） */
export function signTex(title = 'POOL RULES', lines = 5, bg = '#f4f1e8', ink = '#1a1a1a') {
  return memo(`sign|${title}|${lines}|${bg}|${ink}`, () => {
    const W = 256
    const Hh = 320
    const c = mk(W, Hh)
    const g = ctx(c)
    g.fillStyle = bg
    g.fillRect(0, 0, W, Hh)
    g.strokeStyle = ink
    g.lineWidth = 8
    g.strokeRect(10, 10, W - 20, Hh - 20)
    g.fillStyle = ink
    g.font = '400 40px "MV Bebas","Anton",sans-serif'
    g.textAlign = 'center'
    g.fillText(title, W / 2, 70)
    for (let i = 0; i < lines; i++) g.fillRect(36, 110 + i * 38, W - 72 - (i % 2) * 40, 10)
    return toTex(c)
  })
}

/** 烟（透明底，一团软灰） */
export function smokeTex(seed = 1) {
  return memo(`smoke|${seed}`, () => {
    const S = 128
    const c = mk(S, S)
    const g = ctx(c)
    const r = K.rng(seed)
    for (let i = 0; i < 12; i++) {
      const x = S * (0.3 + r() * 0.4)
      const y = S * (0.3 + r() * 0.4)
      const rad = S * (0.15 + r() * 0.2)
      const gr = g.createRadialGradient(x, y, 0, x, y, rad)
      gr.addColorStop(0, 'rgba(235,235,235,0.35)')
      gr.addColorStop(1, 'rgba(235,235,235,0)')
      g.fillStyle = gr
      g.fillRect(0, 0, S, S)
    }
    return toTex(c)
  })
}

/** 蕨叶（透明底，羽状叶） */
export function fernTex(color = '#3d7a2e') {
  return memo(`fern|${color}`, () => {
    const W = 128
    const Hh = 256
    const c = mk(W, Hh)
    const g = ctx(c)
    g.strokeStyle = shade(color, -0.3)
    g.lineWidth = 3
    g.beginPath()
    g.moveTo(W / 2, Hh)
    g.quadraticCurveTo(W / 2 + 6, Hh / 2, W / 2 - 4, 6)
    g.stroke()
    for (let y = 20; y < Hh - 10; y += 9) {
      const w = Math.sin((y / Hh) * Math.PI) * W * 0.45
      for (const s of [-1, 1]) {
        g.fillStyle = shade(color, ((y * 13) % 7) * 0.04 - 0.1)
        g.beginPath()
        g.ellipse(W / 2 + s * w * 0.5, y, w * 0.5, 4, s * 0.35, 0, Math.PI * 2)
        g.fill()
      }
    }
    return toTex(c)
  })
}

/** 树枝剪影（透明底：从一边伸进画面的枝杈 + 叶团） */
export function branchTex(seed = 1, color = '#15181a') {
  return memo(`branch|${seed}|${color}`, () => {
    const W = 512
    const Hh = 512
    const c = mk(W, Hh)
    const g = ctx(c)
    const r = K.rng(seed)
    g.strokeStyle = color
    g.fillStyle = color
    g.lineCap = 'round'
    const grow = (x, y, a, len, w, d) => {
      if (d > 5 || w < 1) return
      const x2 = x + Math.cos(a) * len
      const y2 = y + Math.sin(a) * len
      g.lineWidth = w
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x2, y2)
      g.stroke()
      if (d >= 3) {
        for (let i = 0; i < 3; i++) {
          ellipse(g, x2 + (r() - 0.5) * 30, y2 + (r() - 0.5) * 30, 10 + r() * 16, 6 + r() * 10, r() * 3)
          g.fill()
        }
      }
      const n = 2 + (r() < 0.4 ? 1 : 0)
      for (let i = 0; i < n; i++) grow(x2, y2, a + (r() - 0.5) * 1.3, len * (0.6 + r() * 0.2), w * 0.62, d + 1)
    }
    grow(0, Hh * 0.75, -0.35, 170, 26, 0)
    return toTex(c)
  })
}

/** 斑驳脏污（混在纯色材质上的灰度贴图） */
export function grimeTex(seed = 1, base = '#ffffff', amount = 0.35) {
  return memo(`grime|${seed}|${base}|${amount}`, () => {
    const S = 256
    const c = mk(S, S)
    const g = ctx(c)
    const im = g.createImageData(S, S)
    const [R, G, B] = hexRgb(base)
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const n = fbm((x / S) * 5, (y / S) * 5, seed, 4, 5)
      const k = 1 - amount + amount * (0.4 + n * 0.9)
      const p = (y * S + x) * 4
      im.data[p] = R * k
      im.data[p + 1] = G * k
      im.data[p + 2] = B * k
      im.data[p + 3] = 255
    }
    g.putImageData(im, 0, 0)
    return toTex(c, { repeat: [1, 1] })
  })
}

/** 竖条纹（更衣小屋、遮阳篷） */
export function stripeTex(a = '#ff7fae', b = '#ffffff', n = 6) {
  return memo(`stripe|${a}|${b}|${n}`, () => {
    const S = 128
    const c = mk(S, S)
    const g = ctx(c)
    for (let i = 0; i < n; i++) {
      g.fillStyle = i % 2 ? b : a
      g.fillRect((i * S) / n, 0, S / n + 1, S)
    }
    grain(c, 10, n)
    return toTex(c, { repeat: [1, 1] })
  })
}

/** 文字小画布（车牌、店招） */
export function labelTex(text, bg = '#ffffff', ink = '#111111', w = 256, h = 96) {
  return memo(`label|${text}|${bg}|${ink}|${w}|${h}`, () => {
    const c = mk(w, h)
    const g = ctx(c)
    g.fillStyle = bg
    g.fillRect(0, 0, w, h)
    g.fillStyle = ink
    g.font = `400 ${Math.round(h * 0.62)}px "MV Bebas","Anton",sans-serif`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(text, w / 2, h / 2 + 2)
    return toTex(c)
  })
}

// ── CC0 照片贴图（resources/mg/textures） ─────────────────────────────

export const FILE_TEXTURES = ['concrete', 'plaster', 'wood', 'darkwood', 'cardboard', 'sky', 'felt', 'crumple', 'leather', 'paper', 'linen', 'marble']
const fileImages = new Map()
/** 预先加载（场景搭建前 await） */
export async function preloadFiles(names = FILE_TEXTURES) {
  await Promise.all(
    names.map(
      (n) =>
        new Promise((resolve) => {
          if (fileImages.has(n)) return resolve(null)
          const im = new Image()
          im.crossOrigin = 'anonymous'
          im.onload = () => {
            fileImages.set(n, im)
            resolve(null)
          }
          im.onerror = () => resolve(null)
          im.src = `kb-mg://lib/mg/textures/${n}.jpg`
        })
    )
  )
}
/** 照片贴图（没加载到就退成一张灰色噪声） */
export function fileTex(name, repeat = [1, 1], tint) {
  const base = memo(`file|${name}|${tint || ''}`, () => {
    const im = fileImages.get(name)
    let src = im
    if (!im) {
      return grimeTex(name.length, tint || '#9a9894', 0.5)
    }
    if (tint) {
      const c = mk(Math.min(1024, im.naturalWidth), Math.min(1024, im.naturalHeight))
      const g = ctx(c)
      g.drawImage(im, 0, 0, c.width, c.height)
      g.globalCompositeOperation = 'multiply'
      g.fillStyle = tint
      g.fillRect(0, 0, c.width, c.height)
      src = c
    }
    const t = new THREE.Texture(src)
    t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = THREE.RepeatWrapping
    t.wrapT = THREE.RepeatWrapping
    t.anisotropy = 4
    t.needsUpdate = true
    return t
  })
  return rep(base, repeat[0], repeat[1])
}
