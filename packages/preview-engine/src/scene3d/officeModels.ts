/**
 * 3D合成的内置办公家具（builtin:office-<id>）：办公桌、笔记本电脑、办公椅、咖啡杯、小盆栽。
 *
 * 和低多边形小件（lowpolyModels.ts）不同，这一套按照片感（PBR）做：每种材质一块（桌面、桌腿、挡板…），
 * 导入后是一个节点组，每块一个模型节点，颜色、粗糙度、金属度都能单独改；桌面的木纹、屏幕的画面是随模型的贴图（纹理节点）。
 * 单位米，真实尺寸（桌面高 0.74 米），原点在底部中心（放在 y = 0 的地上），正面朝 +Z（笔记本的屏幕朝 +Z、人坐在 +Z 那边）。
 */
import * as THREE from 'three'
import { SCHOOL_MODELS } from './classroomModels'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { MaterialInfo, ModelAsset, ModelNodeInfo, ModelPart } from './models'

export const OFFICE_PREFIX = 'builtin:office-'

/** 办公桌桌面的高度（米）：摆笔记本、杯子时放在这个高度上 */
export const OFFICE_DESK_TOP = 0.74
/** 办公椅坐垫上表面的高度（米）：角色坐上去时脚底放在这里 */
export const OFFICE_SEAT_TOP = 0.58
/** 投屏大屏幕的屏幕画面（米）：宽、高（16:9）、下沿离地多高；画面正中在 bottom + height / 2，正面在 z = 0 */
export const OFFICE_DISPLAY = { width: 1.894, height: 1.065, bottom: 0.95 } as const
/** 立式竖屏（9:16）：屏幕宽高、下沿离地（米） */
export const OFFICE_DISPLAY_V = { width: 1.0, height: 1.778, bottom: 0.42 } as const
/** 选手奖牌：半径、厚度（米），中心在原点 */
export const OFFICE_MEDAL = { radius: 0.18, thick: 0.032 } as const
/** 展示卡：卡板宽高厚、正面画面宽高（米），中心在原点 */
export const OFFICE_CARD = { width: 0.8, height: 1.1, thick: 0.03, faceW: 0.74, faceH: 1.04, titleScale: [2.6, 0.5], scoreScale: [0.66, 0.46] } as const
/** 数据柱：截面边长（米），高 1 米（底面在原点） */
export const OFFICE_BAR = { width: 0.26 } as const
/** 领奖台：每级宽、深，第 1 / 2 / 3 名的台面高和 x（米） */
export const OFFICE_PODIUM = { step: 0.52, depth: 0.5, tops: [0.42, 0.3, 0.22], x: [0, -0.52, 0.52] } as const

type Mat = Partial<MaterialInfo> & { name: string }
type PartSpec = { id: string; name: string; geometry: THREE.BufferGeometry; material: Mat }
type Spec = { id: string; cn: string; note: string; build: () => { parts: PartSpec[]; textures?: THREE.Texture[] } }

const MAP = (index: number, repeat: [number, number] = [1, 1]): NonNullable<MaterialInfo['maps']['map']> => ({
  index,
  repeat,
  offset: [0, 0],
  rotation: 0,
  channel: 0,
  wrap: 'repeat'
})

// ── 小工具 ──

/** 一组几何合成一块（去掉索引、只留 position / normal / uv） */
function merge(list: THREE.BufferGeometry[], keepUv = false): THREE.BufferGeometry {
  const ready = list.map((g) => {
    const out = g.index ? g.toNonIndexed() : g
    for (const name of Object.keys(out.attributes)) {
      if (name === 'position' || name === 'normal' || (keepUv && name === 'uv')) continue
      out.deleteAttribute(name)
    }
    if (!out.getAttribute('normal')) out.computeVertexNormals()
    if (keepUv && !out.getAttribute('uv')) {
      const n = out.getAttribute('position').count
      out.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2))
    }
    return out
  })
  const merged = ready.length === 1 ? (ready[0] as THREE.BufferGeometry) : mergeGeometries(ready, false)
  if (!merged) throw new Error('办公家具：几何合并失败')
  return merged
}

function at(g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.BufferGeometry {
  if (rz) g.rotateZ(rz)
  if (rx) g.rotateX(rx)
  if (ry) g.rotateY(ry)
  g.translate(x, y, z)
  return g
}

/** 圆角方块（宽、高、深，圆角半径） */
function rbox(w: number, h: number, d: number, r: number, seg = 3): THREE.BufferGeometry {
  const rr = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4)
  return new RoundedBoxGeometry(w, h, d, seg, Math.max(1e-4, rr))
}

function roundedRect(w: number, d: number, r: number): THREE.Shape {
  const x = w / 2
  const y = d / 2
  const s = new THREE.Shape()
  s.moveTo(-x + r, -y)
  s.lineTo(x - r, -y)
  s.quadraticCurveTo(x, -y, x, -y + r)
  s.lineTo(x, y - r)
  s.quadraticCurveTo(x, y, x - r, y)
  s.lineTo(-x + r, y)
  s.quadraticCurveTo(-x, y, -x, y - r)
  s.lineTo(-x, -y + r)
  s.quadraticCurveTo(-x, -y, -x + r, -y)
  return s
}

/** 平放的圆角板：w × d，厚 thick，上表面在 y = top；uv 按米铺（桌面的木纹 1 米一张） */
function slab(w: number, d: number, thick: number, r: number, top: number, bevel = 0.004): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(roundedRect(w - bevel * 2, d - bevel * 2, Math.max(0.001, r - bevel)), {
    depth: thick - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 10
  })
  // 形状在 xy 平面、挤出沿 +z：转平放，厚度朝上（形状的 y 成了 -z）
  g.rotateX(-Math.PI / 2)
  g.translate(0, top - thick + bevel, 0)
  return g
}

function lathe(points: Array<[number, number]>, seg = 40): THREE.BufferGeometry {
  return new THREE.LatheGeometry(
    points.map(([r, y]) => new THREE.Vector2(r, y)),
    seg
  )
}

/** 双轮脚轮：轮胎夹住轮叉，轴帽、转向销和安装座相接。局部 Y=0 是地面。 */
function caster(x: number, z: number, yaw: number, radius: number, mountTop: number): THREE.BufferGeometry {
  const r = radius
  const parts: THREE.BufferGeometry[] = []
  for (const sign of [-1, 1]) {
    const tire = lathe([[0, -0.22*r], [0.86*r, -0.22*r], [r, -0.14*r],
      [r, 0.14*r], [0.86*r, 0.22*r], [0, 0.22*r]], 32)
    parts.push(at(tire, sign * 0.37*r, r, 0, 0, 0, Math.PI / 2))
    parts.push(at(new THREE.CylinderGeometry(0.38*r, 0.38*r, 0.12*r, 20), sign * 0.59*r, r, 0, 0, 0, Math.PI / 2))
  }
  parts.push(at(rbox(0.36*r, 1.32*r, 0.74*r, 0.16*r), 0, 1.48*r, 0))
  const pinBase = 1.92*r
  parts.push(at(new THREE.CylinderGeometry(0.36*r, 0.45*r, mountTop - pinBase, 20), 0, (mountTop + pinBase) / 2, 0))
  return at(merge(parts), x, 0, z, 0, yaw)
}

/** 薄面板的平面圆角和侧边倒角各自定尺寸。正面朝 +Z。 */
function facePlate(w: number, h: number, depth: number, radius: number, bevel: number): THREE.BufferGeometry {
  return slab(w, h, depth, radius, depth / 2, bevel).rotateX(Math.PI / 2)
}

// 边框有内壁和背面；倒角收进设计尺寸，卡面压在内唇下。
function insetRim(w: number, h: number, r: number, openingW: number, openingH: number, innerR: number, depth: number, bevel: number): THREE.BufferGeometry {
  const outer = roundedRect(w - 2 * bevel, h - 2 * bevel, r - bevel)
  const cut = roundedRect(openingW + 2 * bevel, openingH + 2 * bevel, innerR + bevel)
  outer.holes.push(new THREE.Path(cut.getPoints(16).reverse()))
  return new THREE.ExtrudeGeometry(outer, {
    depth: depth - 2 * bevel, bevelThickness: bevel, bevelSize: bevel,
    bevelSegments: 3, curveSegments: 12
  }).translate(0, 0, bevel)
}

function roundedImage(w: number, h: number, radius: number): THREE.BufferGeometry {
  const g = new THREE.ShapeGeometry(roundedRect(w, h, radius), 16)
  const pos = g.getAttribute('position')
  const uv = g.getAttribute('uv')
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h + 0.5)
  return g
}

function mulberry(seed: number): () => number {
  let t = seed >>> 0
  return () => {
    t = (t + 0x6d2b79f5) >>> 0
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

/** 画布贴图（flipY 跟着 three 的默认：图的上沿 = uv 的 v 1） */
function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat = true): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.Texture()
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  const g = cv.getContext('2d')
  if (g) draw(g)
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping
  t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping
  t.anisotropy = 8
  return t
}

/** 浅橡木纹（1 米 × 1 米一张，纹理沿 x）：材质颜色乘在上面，颜色改了木纹还在 */
function oakTexture(): THREE.Texture {
  return canvasTexture(1024, 1024, (g) => {
    const rnd = mulberry(4021)
    g.fillStyle = '#f1e6d6'
    g.fillRect(0, 0, 1024, 1024)
    // 一条条木板缝（很淡）+ 年轮线：沿 x 走、微微起伏
    for (let i = 0; i < 150; i += 1) {
      const y0 = rnd() * 1024
      const amp = 2 + rnd() * 7
      const freq = (1 + rnd() * 3) * (Math.PI * 2) / 1024
      const ph = rnd() * 6
      const dark = rnd()
      g.strokeStyle = dark > 0.86 ? 'rgba(120,82,48,0.30)' : dark > 0.5 ? 'rgba(150,108,70,0.16)' : 'rgba(255,250,240,0.35)'
      g.lineWidth = 0.8 + rnd() * (dark > 0.86 ? 2.4 : 1.6)
      g.beginPath()
      for (let x = 0; x <= 1024; x += 16) {
        const y = y0 + amp * Math.sin(x * freq + ph) + 1.2 * Math.sin(x * freq * 5.3 + ph * 2)
        if (x === 0) g.moveTo(x, y)
        else g.lineTo(x, y)
      }
      g.stroke()
      // 上下各画一遍，接缝处连续
      g.save()
      g.translate(0, y0 > 512 ? -1024 : 1024)
      g.stroke()
      g.restore()
    }
    // 细小的木孔
    for (let i = 0; i < 2600; i += 1) {
      g.fillStyle = `rgba(110,74,44,${0.05 + rnd() * 0.12})`
      g.fillRect(rnd() * 1024, rnd() * 1024, 2 + rnd() * 5, 0.8 + rnd() * 0.8)
    }
  })
}

/** 笔记本屏幕的画面：一个浅色的数据看板（窗口栏、侧边栏、柱状图、折线、几行字） */
function screenTexture(): THREE.Texture {
  return canvasTexture(
    1280,
    800,
    (g) => {
      const W = 1280
      const H = 800
      const bg = g.createLinearGradient(0, 0, W, H)
      bg.addColorStop(0, '#eef3fb')
      bg.addColorStop(1, '#dde7f6')
      g.fillStyle = bg
      g.fillRect(0, 0, W, H)
      // 窗口栏
      g.fillStyle = '#ffffff'
      g.fillRect(0, 0, W, 54)
      for (const [i, c] of ['#ff5f57', '#febc2e', '#28c840'].entries()) {
        g.fillStyle = c
        g.beginPath()
        g.arc(30 + i * 28, 27, 9, 0, Math.PI * 2)
        g.fill()
      }
      g.fillStyle = '#d7dfec'
      roundRect(g, 420, 15, 440, 24, 12)
      // 侧边栏
      g.fillStyle = '#1f2a44'
      g.fillRect(0, 54, 210, H - 54)
      for (let i = 0; i < 7; i += 1) {
        g.fillStyle = i === 1 ? '#4f7cff' : 'rgba(255,255,255,0.22)'
        roundRect(g, 26, 100 + i * 58, i === 1 ? 158 : 120 - (i % 3) * 18, 18, 9)
      }
      // 卡片
      const card = (x: number, y: number, w: number, h: number): void => {
        g.fillStyle = 'rgba(31,42,68,0.07)'
        roundRect(g, x + 3, y + 5, w, h, 18)
        g.fillStyle = '#ffffff'
        roundRect(g, x, y, w, h, 18)
      }
      const kpis = [
        ['#4f7cff', 0.72],
        ['#ff6b5a', 0.48],
        ['#2fbf8f', 0.86]
      ] as const
      kpis.forEach(([c, v], i) => {
        const x = 250 + i * 340
        card(x, 90, 310, 140)
        g.fillStyle = '#c3cde0'
        roundRect(g, x + 26, 118, 110, 14, 7)
        g.fillStyle = '#1f2a44'
        roundRect(g, x + 26, 150, 150, 34, 10)
        g.fillStyle = '#e8edf6'
        roundRect(g, x + 26, 202, 258, 10, 5)
        g.fillStyle = c
        roundRect(g, x + 26, 202, 258 * v, 10, 5)
      })
      // 柱状图
      card(250, 262, 640, 490)
      const bars = [0.42, 0.58, 0.5, 0.74, 0.66, 0.88, 0.8, 0.95]
      bars.forEach((v, i) => {
        const h = 330 * v
        const x = 296 + i * 70
        const grad = g.createLinearGradient(0, 700 - h, 0, 700)
        grad.addColorStop(0, i === bars.length - 1 ? '#ff6b5a' : '#5b86ff')
        grad.addColorStop(1, i === bars.length - 1 ? '#ffb2a8' : '#b9cbff')
        g.fillStyle = grad
        roundRect(g, x, 700 - h, 40, h, 10)
      })
      g.fillStyle = '#c3cde0'
      roundRect(g, 284, 292, 160, 16, 8)
      // 折线
      card(920, 262, 330, 230)
      g.strokeStyle = '#2fbf8f'
      g.lineWidth = 7
      g.lineJoin = 'round'
      g.lineCap = 'round'
      g.beginPath()
        ;[0.3, 0.45, 0.38, 0.62, 0.55, 0.8, 0.74, 0.92].forEach((v, i) => {
          const x = 950 + i * 38
          const y = 460 - v * 150
          if (i === 0) g.moveTo(x, y)
          else g.lineTo(x, y)
        })
      g.stroke()
      // 几行字
      card(920, 522, 330, 230)
      for (let i = 0; i < 5; i += 1) {
        g.fillStyle = i === 0 ? '#1f2a44' : '#d3dbe9'
        roundRect(g, 950, 556 + i * 38, i === 0 ? 170 : 270 - (i % 2) * 70, 16, 8)
      }
    },
    false
  )
}

/**
 * 落地屏（横屏大屏幕、立式竖屏共用）：黑色外壳 + 黑玻璃边框 + 屏幕画面（纹理 0）+ 双立柱支架和带轮底脚。
 * W × H 是屏幕画面，bottom 是屏幕下沿离地，postX 是两根立柱离中线多远
 */
function standDisplay(W: number, H: number, bottom: number, postX: number): { parts: PartSpec[]; textures: THREE.Texture[] } {
  const cy = bottom + H / 2
  const depth = 0.05
  // 外壳（背面 + 一圈边）
  const portrait = H > W
  const housing = [at(facePlate(W + 0.03, H + 0.03, depth, 0.014, 0.004), 0, cy, -depth / 2 + 0.0005)]
  // 正面一层黑玻璃边框，屏幕画面再往前一点
  const bezel = portrait
    ? at(insetRim(W + 0.025, H + 0.025, 0.012, W - 0.001, H - 0.001, 0.007, 0.0045, 0.00065), 0, cy, 0)
    : at(facePlate(W + 0.024, H + 0.024, 0.003, 0.01, 0.0006), 0, cy, 0.0015)
  const screen = portrait ? roundedImage(W, H, 0.007) : new THREE.PlaneGeometry(W, H)
  screen.translate(0, cy, 0.0034)
  // 支架：两根立柱（到屏幕上沿往下 0.25 米）+ 两根横梁 + 两条带轮子的底脚
  const stand: THREE.BufferGeometry[] = []
  const postZ = -depth - 0.045
  const postTop = Math.max(0.6, bottom + H - 0.25)
  const footTop = 0.12
  const beam = Math.min(0.25, H * 0.3)
  const wheels: THREE.BufferGeometry[] = []
  for (const s of [-1, 1]) {
    const x = s * postX
    stand.push(at(rbox(0.06, postTop - footTop, 0.04, 0.006), x, (footTop + postTop) / 2, postZ))
    stand.push(at(rbox(0.092, 0.04, 0.78, 0.009), x, footTop - 0.02, postZ))
    stand.push(at(rbox(0.079, 0.035, 0.063, 0.004), x, footTop + 0.01, postZ))
    for (const offset of [-0.33, 0.33]) wheels.push(caster(x, postZ + offset, 0, 0.032, 0.084))
  }
  for (const y of [cy - beam, cy + beam]) {
    // 横梁夹在立柱和屏幕后壳之间，两端各有一个贴住后壳的安装耳。
    stand.push(at(rbox(postX * 2 + 0.08, 0.056, 0.023, 0.004), 0, y, postZ + 0.03))
    for (const s of [-1, 1]) {
      stand.push(at(rbox(0.094, 0.098, 0.012, 0.004), s * postX, y, -depth - 0.004))
      for (const dy of [-0.036, 0.036]) stand.push(at(new THREE.CylinderGeometry(0.006, 0.006, 0.004, 6), s * postX, y + dy, -depth - 0.011, Math.PI / 2))
    }
  }
  if (portrait) {
    // 背部检修盖用实孔通风，孔底能看到后壳。左右压轨把挂梁扣住。
    const cover = roundedRect(0.455, 0.64, 0.021)
    for (const side of [-1, 1]) {
      for (let row = 0; row < 8; row++) {
        const slot = roundedRect(0.14, 0.009, 0.004).getPoints(8).reverse()
        cover.holes.push(new THREE.Path(slot.map(p => new THREE.Vector2(p.x + side * 0.103, p.y + 0.178 + row * 0.014))))
      }
      stand.push(at(facePlate(0.077, beam * 2 + 0.19, 0.018, 0.009, 0.002), side * 0.178, cy, postZ + 0.016))
      for (const dy of [-beam, beam]) {
        stand.push(at(new THREE.CylinderGeometry(0.011, 0.011, 0.008, 6), side * 0.178, cy + dy, postZ + 0.005, Math.PI / 2))
      }
    }
    const tray = new THREE.ExtrudeGeometry(cover, { depth: 0.008, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 2, curveSegments: 8 })
    housing.push(at(tray, 0, cy, -depth - 0.012))
    housing.push(at(insetRim(0.454, 0.639, 0.021, 0.432, 0.617, 0.016, 0.007, 0.001), 0, cy, -depth - 0.006))
  }
  return {
    parts: [
      { id: 'body', name: '外壳', geometry: merge(housing), material: { name: '黑色外壳', color: '#18191c', metalness: 0.35, roughness: 0.45 } },
      { id: 'bezel', name: '边框', geometry: bezel, material: { name: '黑玻璃', color: '#07080a', roughness: 0.12 } },
      {
        id: 'screen',
        name: '屏幕',
        geometry: screen,
        material: { name: '屏幕', color: '#ffffff', roughness: 0.2, emissive: '#ffffff', emissiveIntensity: 0.9, maps: { map: MAP(0), emissiveMap: MAP(0) } }
      },
      { id: 'stand', name: '支架', geometry: merge(stand), material: { name: '炭黑金属', color: '#2a2c30', metalness: 0.55, roughness: 0.42 } },
      { id: 'wheels', name: '滚轮', geometry: merge(wheels), material: { name: '滚轮', color: '#2c2e32', roughness: 0.6 } }
    ],
    textures: [castIdleTexture(W / H)]
  }
}

/** 奖牌正面没接 logo 时：白底 + 一圈浅灰细线 + 灰色问号 */
function medalIdleTexture(): THREE.Texture {
  return canvasTexture(
    512,
    512,
    (g) => {
      g.fillStyle = '#ffffff'
      g.fillRect(0, 0, 512, 512)
      g.strokeStyle = '#d9dde5'
      g.lineWidth = 10
      g.beginPath()
      g.arc(256, 256, 200, 0, Math.PI * 2)
      g.stroke()
      g.fillStyle = '#b8bfcc'
      g.font = '700 220px sans-serif'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText('?', 256, 268)
    },
    false
  )
}

/** 领奖台号码：一张图横排 2 1 3 的位置换成按名次排（第 1 张 = 第 1 名），透明底深色粗数字 */
function podiumNumberTexture(): THREE.Texture {
  return canvasTexture(
    768,
    256,
    (g) => {
      g.clearRect(0, 0, 768, 256)
      g.textAlign = 'center'
      g.textBaseline = 'middle'
        ;['1', '2', '3'].forEach((n, i) => {
          g.fillStyle = i === 0 ? '#c9952c' : i === 1 ? '#8d96a6' : '#b07846'
          g.font = '800 200px sans-serif'
          g.fillText(n, 128 + i * 256, 140)
        })
    },
    false
  )
}

/** 大屏幕没投屏时的画面：深蓝渐变 + 一个投屏图标（屏幕框 + 左下角三道弧）；aspect = 屏幕宽 / 高（竖屏也不变形） */
function castIdleTexture(aspect = 16 / 9): THREE.Texture {
  const W = aspect >= 1 ? 1600 : Math.round(1600 * aspect)
  const H = aspect >= 1 ? Math.round(1600 / aspect) : 1600
  return canvasTexture(
    W,
    H,
    (g) => {
      const bg = g.createLinearGradient(0, 0, W, H)
      bg.addColorStop(0, '#1b2440')
      bg.addColorStop(1, '#2e4a86')
      g.fillStyle = bg
      g.fillRect(0, 0, W, H)
      const glow = g.createRadialGradient(W * 0.5, H * 0.45, 0, W * 0.5, H * 0.45, W * 0.55)
      glow.addColorStop(0, 'rgba(120,160,255,0.28)')
      glow.addColorStop(1, 'rgba(120,160,255,0)')
      g.fillStyle = glow
      g.fillRect(0, 0, W, H)
      g.strokeStyle = 'rgba(255,255,255,0.85)'
      g.lineWidth = 16
      g.lineCap = 'round'
      g.lineJoin = 'round'
      const x = W / 2 - 170
      const y = H / 2 - 120
      const w = 340
      const h = 230
      g.beginPath()
      g.moveTo(x + 60, y + h)
      g.lineTo(x + w - 18, y + h)
      g.arcTo(x + w, y + h, x + w, y + h - 18, 18)
      g.lineTo(x + w, y + 18)
      g.arcTo(x + w, y, x + w - 18, y, 18)
      g.lineTo(x + 18, y)
      g.arcTo(x, y, x, y + 18, 18)
      g.lineTo(x, y + 70)
      g.stroke()
      for (const r of [40, 80, 120]) {
        g.beginPath()
        g.arc(x, y + h, r, -Math.PI / 2, 0)
        g.stroke()
      }
      g.fillStyle = 'rgba(255,255,255,0.85)'
      g.beginPath()
      g.arc(x + 4, y + h - 4, 12, 0, Math.PI * 2)
      g.fill()
    },
    false
  )
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2)
  g.beginPath()
  g.moveTo(x + rr, y)
  g.arcTo(x + w, y, x + w, y + h, rr)
  g.arcTo(x + w, y + h, x, y + h, rr)
  g.arcTo(x, y + h, x, y, rr)
  g.arcTo(x, y, x + w, y, rr)
  g.closePath()
  g.fill()
}

/** 盆栽的叶子：一片细长的叶子（沿 +Y 长，正面朝 +Z），弯一点 */
function leaf(len: number, wid: number, bend: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(wid, len, 4, 10)
  const pos = g.getAttribute('position')
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i)
    const y = pos.getY(i) + len / 2
    const u = y / len
    // 叶子两头尖、中间宽；越往上越往前弯
    const taper = Math.max(0, Math.sin(Math.PI * Math.min(1, u * 1.04))) ** 0.8
    pos.setXYZ(i, x * taper, y, bend * u * u * len - Math.abs(x) * taper * 0.35)
  }
  g.computeVertexNormals()
  return g
}

type CardKind = 'card' | 'tool-card' | 'contestant-card' | 'title-card' | 'score-card'

const CARD_STYLES = {
  card: { label: '展示卡', ink: '#40566b', edge: '#657687', sx: 1, sy: 1 },
  'tool-card': { label: '工具卡', ink: '#126e75', edge: '#28858a', sx: 1, sy: 1 },
  'contestant-card': { label: '选手卡', ink: '#394f8d', edge: '#566eae', sx: 1, sy: 1 },
  'title-card': { label: '标题横幅', ink: '#27364e', edge: '#425770', sx: OFFICE_CARD.titleScale[0], sy: OFFICE_CARD.titleScale[1] },
  'score-card': { label: '评分牌', ink: '#745531', edge: '#c59b59', sx: OFFICE_CARD.scoreScale[0], sy: OFFICE_CARD.scoreScale[1] }
} as const

function cardSpec(kind: CardKind): Spec {
  const { label, ink, edge, sx, sy } = CARD_STYLES[kind]
  const build: Spec['build'] = () => {
    const w = OFFICE_CARD.width * sx, h = OFFICE_CARD.height * sy
    const fw = OFFICE_CARD.faceW * sx, fh = OFFICE_CARD.faceH * sy
    const radius = Math.min(0.038, (h - fh) * 0.6)
    const innerR = radius * 0.64
    const backing = facePlate(w - 0.002, h - 0.002, 0.024, radius, 0.003).translate(0, 0, -0.003)
    const rim = insetRim(w, h, radius, fw - 0.001, fh - 0.001, innerR, 0.009, 0.0015).translate(0, 0, 0.007)
    const face = roundedImage(fw, fh, innerR).translate(0, 0, 0.013)
    const texture = canvasTexture(1200, Math.round(1200 * fh / fw), g => {
      const {width, height} = g.canvas
      g.fillStyle = '#f6f5f0'
      g.fillRect(0, 0, width, height)
      g.fillStyle = ink
      g.fillRect(width * 0.08, height * 0.16, width * 0.14, height * 0.016)
      g.font = 'bold ' + Math.round(Math.min(height * 0.25, width * 0.19)) + 'px "Microsoft YaHei", sans-serif'
      g.textBaseline = 'middle'
      g.fillText(label, width * 0.08, height * 0.51, width * 0.84)
      g.fillStyle = edge
      g.fillRect(width * 0.08, height * 0.77, width * 0.84, height * 0.004)
    }, false)
    const trim = [rim]
    if (kind === 'tool-card') {
      // 槽内的长压条夹住上下边，立在侧面看也有厚度。
      for (const y of [-1, 1]) trim.push(at(facePlate(w * 0.54, 0.011, 0.004, 0.005, 0.0008), 0, y * (h / 2 - 0.014), 0.016))
    } else if (kind === 'contestant-card') {
      for (const x of [-1, 1]) trim.push(at(facePlate(0.014, h * 0.48, 0.004, 0.006, 0.001), x * (w / 2 - 0.014), 0, 0.016))
    } else if (kind === 'title-card' || kind === 'score-card') {
      for (const x of [-1, 1]) for (const y of [-1, 1]) {
        const r = Math.min((h - fh) * 0.13, 0.007)
        trim.push(at(new THREE.CylinderGeometry(r, r * 1.15, 0.0025, 20), x * (w / 2 - radius), y * (h / 2 - (h - fh) * 0.25), 0.0165, Math.PI/2))
      }
    }
    return { parts: [
      { id: 'board', name: '卡板', geometry: kind === 'card' ? merge([backing, ...trim]) : backing, material: { name: '卡板', color: '#e8eaeb', roughness: 0.48 } },
      { id: 'face', name: '正面', geometry: face, material: { name: '卡面', color: '#ffffff', roughness: 0.45, emissive: '#ffffff', emissiveIntensity: 0.18, maps: { map: MAP(0), emissiveMap: MAP(0) } } },
      ...(kind === 'card' ? [] : [{ id: 'trim', name: '压边', geometry: merge(trim), material: { name: '阳极氧化铝', color: edge, metalness: 0.65, roughness: 0.32 } }])
    ], textures: [texture] }
  }
  return { id: kind, cn: label, note: '带嵌入式可换画面的' + label, build }
}

// ── 每一件 ──

const SPECS: Spec[] = [
  ...SCHOOL_MODELS.map(([id,cn,build]):Spec=>({id,cn,note:'小球课堂 · '+cn,build:()=>{
    const obj=build()
    if (id!=='blackboard') return obj
    const screen=new THREE.PlaneGeometry(3.2,1.8)
    return {parts:[...obj.parts,{id:'screen',name:'手绘板面',geometry:screen,material:{
      name:'哑光黑板',color:'#ffffff',roughness:1,emissive:'#ffffff',emissiveIntensity:.47,maps:{map:MAP(0),emissiveMap:MAP(0)}
    }}],textures:[castIdleTexture(16/9)]}
  }})),
  {
    id: 'desk',
    cn: '办公桌',
    note: '1.4 米宽、0.7 米深、0.74 米高的办公桌：浅橡木桌面（木纹贴图）、炭黑方管桌腿、前面一块挡板',
    build: () => {
      const W = 1.4
      const D = 0.7
      const T = 0.03
      const top = OFFICE_DESK_TOP
      const tube = 0.05
      const frame: THREE.BufferGeometry[] = []
      const railTop = top - T - 0.005
      for (const sx of [-1, 1]) {
        const x = sx * (W / 2 - 0.08)
        frame.push(at(rbox(0.085, 0.008, D - 0.06, 0.002), x, top - T - 0.002, 0))
        frame.push(at(rbox(tube + 0.004, 0.04, D - 0.08, 0.004), x, railTop - 0.02, 0))
        frame.push(at(rbox(0.062, 0.026, D - 0.05, 0.006), x, 0.021, 0))
        for (const sz of [-1, 1]) {
          const z = sz * (D / 2 - 0.07)
          const legTop = railTop - 0.038
          frame.push(at(rbox(tube, legTop - 0.032, tube, 0.004), x, (legTop + 0.032) / 2, z))
          frame.push(at(new THREE.CylinderGeometry(0.023, 0.025, 0.012, 20), x, 0.006, z))
        }
        // 挡板背面的折弯吊耳，从桌板底延伸到挡板内侧。
        const bx = sx * (W / 2 - 0.18)
        const bz = D / 2 - 0.095
        frame.push(at(rbox(0.039, 0.101, 0.009, 0.002), bx, top - T - 0.049, bz))
        frame.push(at(rbox(0.039, 0.005, 0.045, 0.0015), bx, top - T - 0.0015, bz - 0.017))
        frame.push(at(new THREE.CylinderGeometry(0.007, 0.007, 0.005, 12), bx, top - T - 0.08, bz + 0.018, Math.PI / 2))
      }
      frame.push(at(rbox(W - 0.208, 0.033, 0.037, 0.004), 0, railTop - 0.02, -(D / 2 - 0.07)))
      return {
        parts: [
          {
            id: 'top',
            name: '桌面',
            geometry: slab(W, D, T, 0.035, top),
            material: { name: '浅橡木', color: '#d7b28a', roughness: 0.5, maps: { map: MAP(0) } }
          },
          { id: 'frame', name: '桌腿', geometry: merge(frame), material: { name: '炭黑金属', color: '#2a2c30', metalness: 0.55, roughness: 0.42 } },
          {
            id: 'panel',
            name: '挡板',
            geometry: at(rbox(W - 0.26, 0.3, 0.014, 0.006), 0, top - T - 0.2, D / 2 - 0.085),
            material: { name: '挡板', color: '#34373c', metalness: 0.35, roughness: 0.55 }
          }
        ],
        textures: [oakTexture()]
      }
    }
  },
  {
    id: 'laptop',
    cn: '笔记本电脑',
    note: '打开的 14 寸笔记本（32 厘米宽）：银色铝壳、黑色键盘、触控板、亮着的屏幕（屏幕画面是纹理，可换成别的图或视频）、背面一个圆标',
    build: () => {
      const W = 0.32
      const D = 0.224
      const H = 0.015
      const lidH = 0.212
      const lidT = 0.0055
      const open = (112 * Math.PI) / 180
      // 屏幕向后仰：从竖直再往后倒 (开合角 - 90°)
      const tilt = -(open - Math.PI / 2)
      const hingeZ = -D / 2 + 0.006
      const hingeY = H + 0.004
      const lid = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
        g.rotateX(tilt)
        g.translate(0, hingeY, hingeZ)
        return g
      }
      // 键盘：6 行键帽，最下面一行有长空格
      const keys: THREE.BufferGeometry[] = []
      const pitch = 0.0192
      const cap = 0.0158
      const rows = 6
      const kbW = 0.275
      // 最前面一排（空格那排）的中线；往后一排排排到铰链前面
      const kbFront = 0.008
      for (let r = 0; r < rows; r += 1) {
        const z = kbFront - r * pitch
        const h = r === rows - 1 ? cap * 0.55 : cap
        if (r === 0) {
          // 最下面一行：左边几个、空格、右边几个
          const left = [-0.128, -0.108, -0.088, -0.066]
          for (const x of left) keys.push(at(rbox(cap, 0.0022, cap, 0.002, 2), x, H + 0.0011, z))
          keys.push(at(rbox(0.1, 0.0022, cap, 0.002, 2), 0, H + 0.0011, z))
          for (const x of [0.064, 0.086, 0.108, 0.13]) keys.push(at(rbox(cap, 0.0022, cap, 0.002, 2), x, H + 0.0011, z))
          continue
        }
        const n = 14
        const step = kbW / n
        for (let i = 0; i < n; i += 1) keys.push(at(rbox(Math.min(cap, step - 0.0035), 0.0022, h, 0.002, 2), -kbW / 2 + step * (i + 0.5), H + 0.0011, z - (cap - h) / 2))
      }
      const keyGeo = merge(keys)
      // 屏幕面板（uv 0..1 铺满，画面正着）
      const panelW = W - 0.018
      const panelH = lidH - 0.024
      // 边框是贴在外壳正面的一层薄玻璃（厚 1.2 毫米），屏幕画面再往前 0.4 毫米
      const bezel = facePlate(W - 0.004, lidH - 0.004, 0.0012, 0.005, 0.0003)
      bezel.translate(0, lidH / 2, lidT / 2 + 0.0002)
      const screen = new THREE.PlaneGeometry(panelW, panelH)
      screen.translate(0, lidH / 2 + 0.003, lidT / 2 + 0.0002 + 0.0006 + 0.0004)
      const shell = facePlate(W, lidH, lidT, 0.0055, 0.0012)
      shell.translate(0, lidH / 2, 0)
      // 背面的圆标（贴在外壳背面）
      const logo = new THREE.CircleGeometry(0.016, 40)
      logo.rotateY(Math.PI)
      logo.translate(0, lidH * 0.56, -lidT / 2 - 0.0004)
      const deck = slab(W, D, H - 0.003, 0.009, H, 0.0017)
      const baseParts = [deck, slab(W - 0.002, D - 0.002, 0.0034, 0.008, 0.0034, 0.0007)]
      const lidParts = [lid(shell)]
      for (const x of [-0.102, 0.102]) {
        // 两侧固定轴套与中间随盖转动的轴节共轴。轴销贯穿间隙。
        baseParts.push(at(new THREE.CylinderGeometry(0.0031, 0.0031, 0.053, 24), x, hingeY, hingeZ, 0, 0, Math.PI / 2))
        for (const dx of [-0.019, 0.019]) {
          baseParts.push(at(rbox(0.013, 0.009, 0.013, 0.002), x + dx, H, hingeZ + 0.002))
          baseParts.push(at(new THREE.CylinderGeometry(0.0052, 0.0052, 0.014, 32), x + dx, hingeY, hingeZ, 0, 0, Math.PI / 2))
        }
        lidParts.push(at(new THREE.CylinderGeometry(0.0051, 0.0051, 0.023, 32), x, hingeY, hingeZ, 0, 0, Math.PI / 2))
      }
      return {
        parts: [
          {
            id: 'base',
            name: '机身',
            geometry: merge(baseParts),
            material: { name: '银色铝壳', color: '#c3c7cd', metalness: 0.85, roughness: 0.32 }
          },
          { id: 'keys', name: '键盘', geometry: keyGeo, material: { name: '键帽', color: '#1d1e22', metalness: 0.1, roughness: 0.6 } },
          {
            id: 'trackpad',
            name: '触控板',
            geometry: at(slab(0.118, 0.072, 0.0009, 0.004, H + 0.0005, 0.0002), 0, 0, D / 2 - 0.048),
            material: { name: '触控板', color: '#aeb3ba', metalness: 0.6, roughness: 0.22 }
          },
          { id: 'lid', name: '屏幕外壳', geometry: merge(lidParts), material: { name: '银色铝壳', color: '#c3c7cd', metalness: 0.85, roughness: 0.32 } },
          { id: 'bezel', name: '屏幕边框', geometry: lid(bezel), material: { name: '黑色玻璃', color: '#0b0c0e', metalness: 0, roughness: 0.12 } },
          {
            id: 'screen',
            name: '屏幕',
            geometry: lid(screen),
            material: { name: '屏幕', color: '#ffffff', roughness: 0.18, emissive: '#ffffff', emissiveIntensity: 0.85, maps: { map: MAP(0), emissiveMap: MAP(0) } }
          },
          { id: 'logo', name: '背面圆标', geometry: lid(logo), material: { name: '圆标', color: '#eef0f3', metalness: 0.9, roughness: 0.12 } }
        ],
        textures: [screenTexture()]
      }
    }
  },
  {
    id: 'display',
    cn: '投屏大屏幕',
    note: '86 寸落地大屏（屏幕 1.9 米宽、下沿离地 0.95 米）：黑色窄边框、带轮子的双立柱支架；屏幕画面是纹理（默认是「等待投屏」），给纹理节点的「画面」口接图或视频就是投屏',
    build: () => standDisplay(OFFICE_DISPLAY.width, OFFICE_DISPLAY.height, OFFICE_DISPLAY.bottom, 0.56)
  },
  {
    id: 'display-v',
    cn: '立式竖屏',
    note: '立式竖屏（9:16，屏幕 1.0 米宽 × 1.78 米高、下沿离地 0.42 米）：黑色窄边框、带轮子的双立柱支架；屏幕画面是纹理，给纹理节点的「画面」口接竖屏视频 / 图就是投屏',
    build: () => standDisplay(OFFICE_DISPLAY_V.width, OFFICE_DISPLAY_V.height, OFFICE_DISPLAY_V.bottom, 0.3)
  },
  {
    id: 'medal',
    cn: '选手奖牌',
    note: '一枚金边圆奖牌（直径 36 厘米、厚 3 厘米，中心在原点、正面朝 +Z）：正面是纹理（给纹理节点的「画面」口接 logo），背面金色',
    build: () => {
      const R = OFFICE_MEDAL.radius
      const T = OFFICE_MEDAL.thick
      // 卷边绕到正反两面的凹槽底，斜视时也能看见完整的内壁。
      const seat = R * 0.86
      const rim = lathe([[seat - 0.001, -T/2 + 0.001], [seat, -T/2],
        [R - 0.004, -T/2], [R - 0.001, -T/2 + 0.001], [R, -T/2 + 0.004],
        [R, T/2 - 0.004], [R - 0.001, T/2 - 0.001], [R - 0.004, T/2],
        [seat + 0.002, T/2], [seat, T/2 - 0.001], [seat - 0.001, T/2 - 0.003]], 80).rotateX(Math.PI / 2)
      const back = new THREE.CircleGeometry(seat, 80).rotateY(Math.PI)
      back.translate(0, 0, -T / 2 + 0.0005)
      // 正面：圆形贴图（方图的内切圆），比金边低一点点
      const face = new THREE.CircleGeometry(seat, 80)
      face.translate(0, 0, T / 2 - 0.002)
      return {
        parts: [
          { id: 'rim', name: '金边', geometry: rim, material: { name: '金色', color: '#e0b04a', metalness: 1, roughness: 0.28 } },
          { id: 'back', name: '背面', geometry: merge([back]), material: { name: '金色背面', color: '#d3a242', metalness: 1, roughness: 0.36 } },
          {
            id: 'face',
            name: '正面',
            geometry: face,
            material: { name: '奖牌正面', color: '#ffffff', roughness: 0.35, emissive: '#ffffff', emissiveIntensity: 0.25, maps: { map: MAP(0), emissiveMap: MAP(0) } }
          }
        ],
        textures: [medalIdleTexture()]
      }
    }
  },
  cardSpec('card'), cardSpec('tool-card'), cardSpec('contestant-card'), cardSpec('title-card'), cardSpec('score-card'),
  {
    id: 'bar',
    cn: '数据柱',
    note: '一根圆角方柱（26 厘米见方、1 米高，底面在原点）：纵向缩放就是柱子高度（100% = 1 米），颜色随便改',
    build: () => ({
      parts: [{ id: 'bar', name: '柱子', geometry: merge([at(rbox(OFFICE_BAR.width, 1, OFFICE_BAR.width, 0.03, 4), 0, 0.5, 0)]), material: { name: '柱子', color: '#4b7bec', roughness: 0.32, metalness: 0.05 } }]
    })
  },
  {
    id: 'podium',
    cn: '领奖台',
    note: '三级领奖台（中间第一、左边第二、右边第三，每级 52 厘米宽，深 50 厘米），正面写着 1 2 3',
    build: () => {
      const W = OFFICE_PODIUM.step
      const D = OFFICE_PODIUM.depth
      const blocks: THREE.BufferGeometry[] = []
      const plaques: THREE.BufferGeometry[] = []
      OFFICE_PODIUM.tops.forEach((h, rank) => {
        const x = OFFICE_PODIUM.x[rank] as number
        blocks.push(at(rbox(W - 0.012, h - 0.02, D, 0.014, 3), x, (h - 0.02) / 2, 0))
        // 每级的踏面下缘嵌在台体里，号码覆在浅浮雕面牌上。
        blocks.push(at(rbox(W - 0.005, 0.023, D + 0.009, 0.006), x, h - 0.0115, 0))
        blocks.push(at(facePlate(W * 0.54, h * 0.86, 0.007, 0.014, 0.0015), x, h * 0.5, D / 2 + 0.002))
        // 正面的号码牌：一张图横着排 1 2 3，每块牌子取自己那三分之一
        const numberSize = Math.min(W * 0.5, h * 0.8)
        const p = new THREE.PlaneGeometry(numberSize, numberSize)
        const uv = p.getAttribute('uv')
        for (let i = 0; i < uv.count; i += 1) uv.setX(i, (rank + uv.getX(i)) / 3)
        p.translate(x, h * 0.5, D / 2 + 0.0059)
        plaques.push(p)
      })
      return {
        parts: [
          { id: 'blocks', name: '台子', geometry: merge(blocks), material: { name: '白色台子', color: '#f4f5f7', roughness: 0.42 } },
          {
            id: 'numbers',
            name: '号码',
            geometry: merge(plaques, true),
            material: { name: '号码', color: '#ffffff', roughness: 0.4, alphaMode: 'blend', maps: { map: MAP(0) } }
          }
        ],
        textures: [podiumNumberTexture()]
      }
    }
  },
  {
    id: 'trophy',
    cn: '奖杯',
    note: '金色奖杯（38 厘米高，带两只把手和深色底座），底面在原点',
    build: () => {
      const cup = lathe([
        [0.0001, 0.13],
        [0.02, 0.135],
        [0.03, 0.15],
        [0.07, 0.22],
        [0.09, 0.3],
        [0.095, 0.37],
        [0.088, 0.372],
        [0.083, 0.3],
        [0.0001, 0.29]
      ])
      const stem = lathe([
        [0.0001, 0.06],
        [0.035, 0.06],
        [0.016, 0.085],
        [0.013, 0.12],
        [0.025, 0.135],
        [0.0001, 0.135]
      ])
      const handles: THREE.BufferGeometry[] = []
      for (const s of [-1, 1]) {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(s * 0.089, 0.33, 0), new THREE.Vector3(s * 0.129, 0.34, 0),
          new THREE.Vector3(s * 0.121, 0.285, 0), new THREE.Vector3(s * 0.077, 0.25, 0)
        ])
        handles.push(new THREE.TubeGeometry(curve, 32, 0.007, 12, false))
      }
      const base = at(rbox(0.16, 0.06, 0.16, 0.012, 3), 0, 0.03, 0)
      return {
        parts: [
          { id: 'cup', name: '杯身', geometry: merge([cup, stem, ...handles]), material: { name: '金色', color: '#e6b443', metalness: 1, roughness: 0.22, doubleSided: true } },
          { id: 'base', name: '底座', geometry: merge([base]), material: { name: '深色底座', color: '#24262b', roughness: 0.4, metalness: 0.3 } }
        ]
      }
    }
  },
  {
    id: 'chair',
    cn: '办公椅',
    note: '带五星脚和滚轮的办公椅：深灰坐垫和靠背、黑色椅脚。坐垫上表面高 0.58 米（角色坐上去脚底放在这个高度）',
    build: () => {
      const seatTop = OFFICE_SEAT_TOP
      const cushion: THREE.BufferGeometry[] = [at(rbox(0.5, 0.075, 0.48, 0.035, 4), 0, seatTop - 0.0375, 0)]
      // 靠背：微微后仰的一块软垫
      const back = rbox(0.46, 0.5, 0.065, 0.03, 4)
      back.translate(0, 0.25, 0)
      back.rotateX(-0.16)
      back.translate(0, seatTop + 0.1, -0.235)
      cushion.push(back)
      const base: THREE.BufferGeometry[] = []
      // 气杆 + 外套管
      base.push(at(new THREE.CylinderGeometry(0.022, 0.022, seatTop - 0.18, 24), 0, 0.12 + (seatTop - 0.18) / 2, 0))
      base.push(at(new THREE.CylinderGeometry(0.034, 0.038, 0.2, 24), 0, 0.17, 0))
      // 坐垫底下的底盘
      base.push(at(rbox(0.26, 0.035, 0.24, 0.01), 0, seatTop - 0.09, 0))
      // 连到靠背的弯钢
      const spine = new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, seatTop - 0.09, -0.08),
          new THREE.Vector3(0, seatTop - 0.075, -0.22),
          new THREE.Vector3(0, seatTop + 0.02, -0.265),
          new THREE.Vector3(0, seatTop + 0.2, -0.26)
        ]),
        24,
        0.018,
        12
      )
      // 靠背支座压在背垫背侧，气压杆滑入坐垫托盘下面的轴套。
      base.push(spine, at(rbox(0.155, 0.115, 0.026, 0.009), 0, seatTop + 0.19, -0.28, -0.16))
      base.push(at(new THREE.CylinderGeometry(0.036, 0.028, 0.035, 32), 0, seatTop - 0.118, 0))
      base.push(lathe([[0.018, 0.065], [0.052, 0.065], [0.058, 0.075], [0.055, 0.101],
        [0.043, 0.112], [0.026, 0.112]]))
      const wheels: THREE.BufferGeometry[] = []
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * Math.PI * 2 + Math.PI / 10
        const arm = rbox(0.277, 0.032, 0.047, 0.01)
        arm.translate(0.17, 0, 0).rotateZ(-0.095).rotateY(a).translate(0, 0.097, 0)
        base.push(arm)
        const x = Math.cos(a) * 0.289
        const z = -Math.sin(a) * 0.289
        base.push(at(new THREE.CylinderGeometry(0.022, 0.018, 0.029, 24), x, 0.066, z))
        wheels.push(caster(x, z, a, 0.026, 0.061))
      }
      return {
        parts: [
          { id: 'cushion', name: '坐垫和靠背', geometry: merge(cushion), material: { name: '深灰布面', color: '#3d424a', roughness: 0.92 } },
          { id: 'base', name: '椅脚', geometry: merge(base), material: { name: '黑色塑料', color: '#1c1d20', metalness: 0.2, roughness: 0.45 } },
          { id: 'wheels', name: '滚轮', geometry: merge(wheels), material: { name: '滚轮', color: '#2c2e32', roughness: 0.6 } }
        ]
      }
    }
  },
  {
    id: 'mug',
    cn: '咖啡杯',
    note: '一只白瓷马克杯（9 厘米高，带把手），里面是咖啡',
    build: () => {
      const body = lathe([[0, 0.002], [0.031, 0.002], [0.032, 0], [0.035, 0],
        [0.0385, 0.003], [0.0396, 0.008], [0.04, 0.0875], [0.0398, 0.0894],
        [0.0388, 0.09], [0.0378, 0.0896], [0.0374, 0.088], [0.0365, 0.012],
        [0.034, 0.008], [0, 0.008]], 56)
      const arc = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.0378, 0.069, 0), new THREE.Vector3(0.058, 0.071, 0),
        new THREE.Vector3(0.067, 0.054, 0), new THREE.Vector3(0.06, 0.034, 0),
        new THREE.Vector3(0.038, 0.027, 0)
      ])
      const handle = new THREE.TubeGeometry(arc, 36, 0.0057, 16, false)
      const mounts = [0.027, 0.069].map(y =>
        at(new THREE.SphereGeometry(1, 24, 16).scale(0.006, 0.008, 0.0075), 0.038, y, 0))
      const coffee = lathe([[0.0375, 0.079], [0.0362, 0.0782], [0.034, 0.078], [0, 0.078]], 56)
      return {
        parts: [
          { id: 'cup', name: '杯子', geometry: merge([body, handle, ...mounts]), material: { name: '白瓷', color: '#f6f4f0', roughness: 0.18 } },
          { id: 'coffee', name: '咖啡', geometry: coffee, material: { name: '咖啡', color: '#4a2c1a', roughness: 0.08 } }
        ]
      }
    }
  },
  {
    id: 'plant',
    cn: '小盆栽',
    note: '一盆桌面绿植（陶瓷白盆、深色土、十来片长叶子），约 32 厘米高',
    build: () => {
      const rnd = mulberry(77)
      const pot = lathe([[0, 0.002], [0.044, 0.002], [0.046, 0], [0.05, 0],
        [0.055, 0.004], [0.058, 0.011], [0.065, 0.099], [0.0665, 0.104],
        [0.0668, 0.108], [0.0655, 0.1105], [0.0625, 0.111], [0.0605, 0.1095],
        [0.06, 0.106], [0.054, 0.022], [0.051, 0.018], [0, 0.018]], 56)
      const soil = lathe([[0.0602, 0.097], [0.057, 0.099], [0.041, 0.101], [0, 0.102]], 56)
      const leaves: THREE.BufferGeometry[] = []
      const n = 13
      for (let i = 0; i < n; i += 1) {
        const a = (i / n) * Math.PI * 2 + rnd() * 0.4
        const len = 0.17 + rnd() * 0.08
        const blade = leaf(len, 0.028 + rnd() * 0.01, 0.35 + rnd() * 0.35)
        blade.translate(0, 0.02, 0)
        const stalk = at(new THREE.CylinderGeometry(0.0013, 0.0023, 0.036, 10), 0, 0.018, 0)
        const g = merge([blade, stalk])
        g.rotateX(0.19 + rnd() * 0.67)
        g.rotateY(a)
        g.translate(Math.sin(a) * 0.009, 0.094, Math.cos(a) * 0.009)
        leaves.push(g)
      }
      return {
        parts: [
          { id: 'pot', name: '花盆', geometry: merge([pot]), material: { name: '白瓷盆', color: '#efede9', roughness: 0.35 } },
          { id: 'soil', name: '土', geometry: soil, material: { name: '土', color: '#3b2a20', roughness: 1 } },
          { id: 'leaves', name: '叶子', geometry: merge(leaves), material: { name: '叶子', color: '#4f8f4a', roughness: 0.55, doubleSided: true } }
        ]
      }
    }
  }
]

export const OFFICE_MODELS: ReadonlyArray<{ file: string; id: string; name: string; note: string }> = SPECS.map((s) => ({
  file: `${OFFICE_PREFIX}${s.id}`,
  id: s.id,
  name: s.cn,
  note: s.note
}))

export function officeName(file: string): string | null {
  const id = file.startsWith(OFFICE_PREFIX) ? file.slice(OFFICE_PREFIX.length) : ''
  return SPECS.find((s) => s.id === id)?.cn ?? null
}

const BASE: MaterialInfo = {
  name: '',
  color: '#ffffff',
  metalness: 0,
  roughness: 0.5,
  emissive: '#000000',
  emissiveIntensity: 1,
  opacity: 1,
  alphaMode: 'opaque',
  alphaCutoff: 0.5,
  doubleSided: false,
  vertexColors: false,
  normalScale: 1,
  aoIntensity: 1,
  maps: {}
}

export function buildOfficeAsset(file: string): ModelAsset {
  const id = file.slice(OFFICE_PREFIX.length)
  const spec = SPECS.find((s) => s.id === id)
  if (!spec) throw new Error(`没有这个内置办公家具：${id}`)
  const built = spec.build()
  const parts = new Map<string, ModelPart>()
  const materials = new Map<string, MaterialInfo>()
  const box = new THREE.Box3()
  for (const p of built.parts) {
    p.geometry.computeBoundingBox()
    p.geometry.computeBoundingSphere()
    if (p.geometry.boundingBox) box.union(p.geometry.boundingBox)
    parts.set(p.id, { id: p.id, name: p.name, geometry: p.geometry, material: null })
    materials.set(p.id, { ...BASE, ...p.material, maps: { ...(p.material.maps ?? {}) } })
  }
  const node: ModelNodeInfo = {
    path: id,
    name: spec.cn,
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    parts: [...parts.keys()],
    light: null,
    camera: null,
    children: []
  }
  return {
    path: file,
    format: 'gltf',
    parts,
    partOrder: [...parts.keys()],
    nodes: [node],
    textures: built.textures ?? [],
    bounds: { min: [box.min.x, box.min.y, box.min.z], max: [box.max.x, box.max.y, box.max.z] },
    animations: 0,
    materialOf: (partId) => {
      const m = materials.get(partId)
      return m ? { ...m, maps: { ...m.maps } } : null
    },
    cameraPose: () => null
  }
}
