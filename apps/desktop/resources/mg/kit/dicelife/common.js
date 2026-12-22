/**
 * 骰子人生 —— 零件共用的小工具：缓动、确定的随机、画布贴图、几种常用材质。
 * 所有零件都只依赖传进来的 THREE（不自己 import），方便测试台和 MG 场景共用。
 */
export const TAU = Math.PI * 2
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
export const c01 = (v) => clamp(v, 0, 1)
export const lerp = (a, b, t) => a + (b - a) * t
export const smooth = (x) => {
  const t = c01(x)
  return t * t * (3 - 2 * t)
}
export const smoother = (x) => {
  const t = c01(x)
  return t * t * t * (t * (t * 6 - 15) + 10)
}
export const easeOut = (x, p = 3) => 1 - Math.pow(1 - c01(x), p)
export const easeIn = (x, p = 3) => Math.pow(c01(x), p)
/** 回弹：冲过一点再回来 */
export const backOut = (x, s = 1.6) => {
  const t = c01(x) - 1
  return 1 + (s + 1) * t * t * t + s * t * t
}
export const hash = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

export const FONTS = {
  serif: '"Noto Serif SC","Source Han Serif SC","Songti SC",serif',
  sans: '"Noto Sans SC","Source Han Sans SC","Microsoft YaHei",sans-serif'
}

/** 画一张画布贴图：draw(g, w, h)。srgb = 颜色贴图（法线 / 粗糙度图传 false） */
export function canvasTex(THREE, w, h, draw, { srgb = true, repeat = null, aniso = 8 } = {}) {
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  const g = cv.getContext('2d')
  draw(g, w, h)
  const tex = new THREE.CanvasTexture(cv)
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = aniso
  if (repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping
    tex.repeat.set(repeat[0], repeat[1])
  }
  return tex
}

/** 木纹（横向纹理）：base 底色、dark 纹路色 */
export function woodTex(THREE, { base = '#6b4126', dark = '#3d2414', seed = 1, w = 1024, h = 512, rings = 46 } = {}) {
  return canvasTex(THREE, w, h, (g) => {
    g.fillStyle = base
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < rings; i++) {
      const y0 = hash(i * 3.1 + seed) * h
      const amp = 4 + hash(i * 7.7 + seed) * 16
      const fr = 0.002 + hash(i * 1.3 + seed) * 0.006
      g.strokeStyle = dark
      g.globalAlpha = 0.08 + hash(i * 5.9 + seed) * 0.22
      g.lineWidth = 1 + hash(i * 2.2 + seed) * 4
      g.beginPath()
      for (let x = 0; x <= w; x += 8) {
        const y = y0 + Math.sin(x * fr + i) * amp + Math.sin(x * fr * 3.7 + i * 2) * amp * 0.3
        x ? g.lineTo(x, y) : g.moveTo(x, y)
      }
      g.stroke()
    }
    // 细毛孔
    g.globalAlpha = 0.07
    for (let i = 0; i < 4000; i++) {
      g.fillStyle = hash(i * 0.37 + seed) > 0.5 ? dark : '#000'
      g.fillRect(hash(i * 1.91 + seed) * w, hash(i * 2.73 + seed) * h, 2 + hash(i) * 10, 1)
    }
    g.globalAlpha = 1
  })
}

/** 绒布（槽底）：细噪点 */
export function feltTex(THREE, { base = '#1f5a3c', seed = 3, size = 512 } = {}) {
  return canvasTex(
    THREE,
    size,
    size,
    (g) => {
      g.fillStyle = base
      g.fillRect(0, 0, size, size)
      const img = g.getImageData(0, 0, size, size)
      for (let i = 0; i < img.data.length; i += 4) {
        const n = (hash(i * 0.013 + seed) - 0.5) * 26
        img.data[i] += n
        img.data[i + 1] += n
        img.data[i + 2] += n
      }
      g.putImageData(img, 0, 0)
    },
    { repeat: [6, 6] }
  )
}

/** 拉丝金属的粗糙度起伏（灰度） */
export function brushedTex(THREE, { size = 512, seed = 5 } = {}) {
  return canvasTex(
    THREE,
    size,
    size,
    (g) => {
      g.fillStyle = '#808080'
      g.fillRect(0, 0, size, size)
      for (let y = 0; y < size; y++) {
        const v = 110 + hash(y * 0.71 + seed) * 50
        g.fillStyle = `rgb(${v},${v},${v})`
        g.globalAlpha = 0.5
        g.fillRect(0, y, size, 1)
      }
      g.globalAlpha = 1
    },
    { srgb: false, repeat: [2, 2] }
  )
}

/** 常用材质 */
export function mats(THREE) {
  const std = (o) => new THREE.MeshStandardMaterial(o)
  const phys = (o) => new THREE.MeshPhysicalMaterial(o)
  return {
    brass: std({ color: '#c9a04a', metalness: 1, roughness: 0.32 }),
    darkBrass: std({ color: '#8a6a2e', metalness: 1, roughness: 0.42 }),
    bronze: std({ color: '#7a5634', metalness: 1, roughness: 0.38 }),
    iron: std({ color: '#2a2a2c', metalness: 0.85, roughness: 0.5 }),
    chrome: std({ color: '#e8e8ea', metalness: 1, roughness: 0.12 }),
    black: std({ color: '#101012', metalness: 0.2, roughness: 0.55 }),
    rubber: std({ color: '#141414', metalness: 0, roughness: 0.85 }),
    beige: std({ color: '#d9cfb6', metalness: 0, roughness: 0.62 }),
    beigeDark: std({ color: '#b9ae93', metalness: 0, roughness: 0.66 }),
    lacquerRed: phys({ color: '#8e1414', metalness: 0, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.12 }),
    lacquerBlack: phys({ color: '#141210', metalness: 0, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.15 }),
    glass: phys({ color: '#ffffff', metalness: 0, roughness: 0.04, transmission: 0, transparent: true, opacity: 0.16, clearcoat: 1 }),
    plasticGray: std({ color: '#c8c8c4', metalness: 0, roughness: 0.48 }),
    plasticDark: std({ color: '#3a3b3e', metalness: 0, roughness: 0.5 })
  }
}

/** 圆角矩形路径（canvas） */
export function rrect(g, x, y, w, h, r) {
  g.beginPath()
  g.moveTo(x + r, y)
  g.arcTo(x + w, y, x + w, y + h, r)
  g.arcTo(x + w, y + h, x, y + h, r)
  g.arcTo(x, y + h, x, y, r)
  g.arcTo(x, y, x + w, y, r)
  g.closePath()
}

/** 圆角矩形的 Shape（three.js），中心在原点 */
export function rrShape(THREE, w, h, r) {
  const s = new THREE.Shape()
  const x = -w / 2
  const y = -h / 2
  s.moveTo(x + r, y)
  s.lineTo(x + w - r, y)
  s.quadraticCurveTo(x + w, y, x + w, y + r)
  s.lineTo(x + w, y + h - r)
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  s.lineTo(x + r, y + h)
  s.quadraticCurveTo(x, y + h, x, y + h - r)
  s.lineTo(x, y + r)
  s.quadraticCurveTo(x, y, x + r, y)
  return s
}

/** 把 mesh 都设成投射 / 接收阴影 */
export function shadowAll(obj, cast = true, receive = true) {
  obj.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = cast
      o.receiveShadow = receive
    }
  })
  return obj
}
