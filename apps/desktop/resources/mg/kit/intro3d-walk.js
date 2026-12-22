/**
 * intro3d-walk.js —— 地面大字：低模（多面体拼的、平直着色）小人在一大片地面上走，标题像印在地上一样（有透视、人影落在字上），人从字上走过去。
 *
 * 世界：地面是 y = 0 的 XZ 平面，镜头在 +z 那边斜着往下看（往前走 = −z，画面里往上走）。人高约 1 个单位（≈ 1.7 米）。
 * 地面分三层：
 * - 底：不受光的底色贴图（颜色和配色档一模一样；柔和的光斑、一圈圈弧形的明暗带画在贴图里，贴图外面夹边成底色，看不到边）；
 * - 字：一张贴在地上的透明贴图。逐字出现靠一张「顺序图」（每个字填一个灰度 = 第几个出来），着色器里按进度比；
 * - 影子：单独一层 ShadowMaterial 盖在字上面（人影落在字上），软阴影用 VSM 模糊；脚底再垫一块柔和的接触阴影。
 * 小人：棱柱身体、二十面体头、可选的发型 / 帽子 / 背包 / 围巾 / 托特包 / 公文包，五套穿着（休闲 / 糖果色 / 通勤 / 冬装 / 石膏白）。
 * 走路按「走过的距离」算步态（大腿、膝盖、手臂、身体起伏、肩膀扭动），脚步和移动对得上；每一帧只由时间决定。
 *
 * cfg：crowd 行人怎么走（forward / cross / crowd / parade / gather / lone / loop），figure 穿着，floor 地面配色，
 * reveal 字怎么出来（static / ink / fade / wipe），shot 镜头（high / top / crane / track / push），finale hold 停在地面 / fill 推进字里、第一个素材铺满。
 */
import * as THREE from 'three'
import * as K from './intro3d-kit.js'

/** 逐字出现的柔边（进度单位）；shared/introType.ts 排「印字」音效用的是同一个数 */
const SOFT = 0.12

const FLOORS = {
  peach: { base: '#e2b8a0', light: '#efccb7', shade: '#c4917a', ink: '#6b4650', shadow: '#6e3f30' },
  sand: { base: '#e4d3b5', light: '#f1e4cb', shade: '#c9b08b', ink: '#5a4630', shadow: '#5f4a2c' },
  mint: { base: '#bfdccf', light: '#d4ebe1', shade: '#9cc2b1', ink: '#2c5a50', shadow: '#24493f' },
  lilac: { base: '#cdc2e0', light: '#ded6ed', shade: '#aa9dc6', ink: '#463a68', shadow: '#392e5c' },
  sky: { base: '#b8cfe4', light: '#cee1f1', shade: '#94b0cd', ink: '#28466a', shadow: '#1f3a5c' },
  concrete: { base: '#c8c6c1', light: '#d9d7d2', shade: '#a8a6a1', ink: '#353537', shadow: '#2a2a2e' },
  terracotta: { base: '#cf8a6a', light: '#dea183', shade: '#ae6a4d', ink: '#4e2216', shadow: '#4a1c10' },
  snow: { base: '#eceff3', light: '#f9fafc', shade: '#d0d7e0', ink: '#53647d', shadow: '#3e4d68' },
  night: { base: '#1f222a', light: '#5d5a58', shade: '#121419', ink: '#f1e8d6', shadow: '#000000', dark: true }
}

const SKIN = ['#f1c9a5', '#e3b088', '#c98d5f', '#8d5a3b', '#f6dcc8', '#b77b52']
const HAIR = ['#2b1d14', '#4a3426', '#7a5230', '#c9a66b', '#1c1c1c', '#8f8f8f', '#d8d2c8', '#9c3d22']

/**
 * 五套穿着：颜色表 + 各种配件出现的概率。mono = 全身同一种颜色（石膏 / 雕塑感，靠多面体的棱面出明暗）。
 * hats / hairs = 能抽到哪几种帽子 / 发型。
 */
const FIGURES = {
  casual: {
    tops: ['#d9a441', '#3f7f8c', '#e07a5f', '#2f4b7c', '#7d8f4e', '#efe6d0', '#b5654f', '#5b8e7d', '#8e7cc3', '#c44536'],
    bottoms: ['#2d3142', '#4f5d75', '#7a5c48', '#3d405b', '#cdbb94', '#5f6b5a', '#26334d'],
    shoes: ['#2b2b2b', '#5d4037', '#efefef', '#8a8a8a'],
    coats: ['#8c6a4f', '#4a5a6a', '#a0522d', '#556b2f', '#c9b38f'],
    bags: ['#e9c46a', '#264653', '#f4a261', '#2a9d8f', '#e76f51'],
    scarves: ['#e9c46a', '#e63946', '#f1faee'],
    hats: ['cap', 'bucket', 'sunhat', 'beanie'],
    hairs: ['short', 'short', 'bob', 'bun', 'tail', 'long', 'bald'],
    p: { hat: 0.28, pack: 0.25, tote: 0.18, brief: 0, scarf: 0.06, coat: 0.16, dress: 0.16, short: 0.4 }
  },
  bright: {
    tops: ['#ff6b6b', '#ffd93d', '#6bcb77', '#4d96ff', '#ff8fab', '#9b5de5', '#00bbf9', '#f15bb5', '#fe7f2d'],
    bottoms: ['#fdfdfd', '#2b2d42', '#fee440', '#00c2a8', '#3a86ff', '#ff5d8f'],
    shoes: ['#ffffff', '#2b2b2b', '#ff006e'],
    coats: ['#ffbe0b', '#8338ec', '#3a86ff'],
    bags: ['#ffbe0b', '#fb5607', '#ff006e', '#8338ec', '#3a86ff'],
    scarves: ['#ffbe0b', '#ff006e', '#ffffff'],
    hats: ['cap', 'bucket', 'sunhat'],
    hairs: ['short', 'bob', 'bun', 'tail', 'long'],
    p: { hat: 0.4, pack: 0.3, tote: 0.15, brief: 0, scarf: 0.05, coat: 0.1, dress: 0.2, short: 0.6 }
  },
  office: {
    tops: ['#2f3e46', '#354f52', '#1d3557', '#3d3d3d', '#6c757d', '#e9ecef', '#8d99ae', '#5c4d3c'],
    bottoms: ['#1b1b1e', '#2b2d42', '#3d405b', '#495057', '#22333b'],
    shoes: ['#141414', '#3e2723'],
    coats: ['#2b2d42', '#5c4d3c', '#6b705c', '#1d3557', '#a3a3a3', '#c2b280'],
    bags: ['#3e2723', '#141414', '#5d4037'],
    scarves: ['#b23a48', '#e9ecef', '#2f3e46'],
    hats: ['cap'],
    hairs: ['short', 'short', 'bob', 'bun', 'bald'],
    p: { hat: 0.04, pack: 0.1, tote: 0.12, brief: 0.45, scarf: 0.08, coat: 0.5, dress: 0.08, short: 0 }
  },
  winter: {
    tops: ['#9d0208', '#264653', '#e76f51', '#6d597a', '#355070', '#bc6c25', '#f4f1de', '#2a9d8f'],
    bottoms: ['#2d3142', '#3d405b', '#22223b', '#4a4e69'],
    shoes: ['#3e2723', '#2b2b2b', '#795548'],
    coats: ['#9d0208', '#264653', '#e76f51', '#6d597a', '#355070', '#bc6c25', '#f4f1de', '#2a9d8f'],
    bags: ['#3e2723', '#e9c46a', '#264653'],
    scarves: ['#e9c46a', '#f4a261', '#ffffff', '#e63946', '#2a9d8f'],
    hats: ['beanie'],
    hairs: ['short', 'bob', 'long', 'tail'],
    p: { hat: 0.75, pack: 0.15, tote: 0.1, brief: 0, scarf: 0.8, coat: 0.9, dress: 0, short: 0 }
  },
  mono: {
    mono: ['#f2ece3', '#ebe4d9', '#f6f2ec', '#e6dfd3'],
    hats: ['cap', 'sunhat', 'bucket', 'beanie'],
    hairs: ['short', 'short', 'bob', 'bun', 'tail', 'bald'],
    p: { hat: 0.3, pack: 0.2, tote: 0.15, brief: 0.1, scarf: 0.1, coat: 0.2, dress: 0.15, short: 0 }
  }
}

const HIP = 0.47
const pick = (R, list) => list[Math.floor(R() * list.length) % list.length]
const hexA = (hex, a) => {
  const n = parseInt(String(hex).replace('#', ''), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}
/** 角度插值（走最短的那边） */
const lerpAngle = (a, b, k) => {
  const d = ((((b - a + Math.PI) % K.TAU) + K.TAU) % K.TAU) - Math.PI
  return a + d * k
}

// ── 地面贴图 ────────────────────────────────────────────────────────

/** 地面中间 span × span 个单位的底色贴图：大光斑 + 几圈弧形明暗带（缓坡那种），四周收回纯底色 */
function floorCanvas(F, seed, span) {
  const S = 2048
  const c = K.mkCanvas(S, S)
  const g = K.ctx2d(c)
  const u = S / span
  const X = (x) => S / 2 + x * u
  const Z = (z) => S / 2 + z * u
  const R = K.rng(seed + 77)
  g.fillStyle = F.base
  g.fillRect(0, 0, S, S)
  if (F.dark) {
    // 夜色：中间一圈顶光照亮的地面
    // 光圈只比字大一点（画面里看得出圆边，人走出去就进了暗处）
    const pool = g.createRadialGradient(X(0), Z(-0.1), 0, X(0), Z(-0.1), 1.9 * u)
    pool.addColorStop(0, hexA(F.light, 1))
    pool.addColorStop(0.6, hexA(F.light, 0.75))
    pool.addColorStop(1, hexA(F.light, 0))
    g.fillStyle = pool
    g.fillRect(0, 0, S, S)
  } else {
    const lx = 0.8 + (R() - 0.5) * 1.5
    const lz = -1.2 + (R() - 0.5) * 1.5
    const pool = g.createRadialGradient(X(lx), Z(lz), 0, X(lx), Z(lz), 6 * u)
    pool.addColorStop(0, hexA(F.light, 0.75))
    pool.addColorStop(1, hexA(F.light, 0))
    g.fillStyle = pool
    g.fillRect(0, 0, S, S)
  }
  // 弧形明暗带：几个很大的圆，暗的一道旁边跟一道亮的
  g.filter = `blur(${Math.round(0.5 * u)}px)`
  const arcs = [
    [-8 + (R() - 0.5) * 3, 6 + (R() - 0.5) * 3, 9 + R() * 3],
    [9 + (R() - 0.5) * 3, -7 + (R() - 0.5) * 3, 8 + R() * 3],
    [-3 + (R() - 0.5) * 4, -12 + (R() - 0.5) * 3, 10 + R() * 4]
  ]
  arcs.forEach(([cx, cz, r], i) => {
    g.lineWidth = (0.9 + R() * 0.7) * u
    g.strokeStyle = hexA(F.shade, F.dark ? 0.5 : i === 2 ? 0.2 : 0.34)
    g.beginPath()
    g.arc(X(cx), Z(cz), r * u, 0, K.TAU)
    g.stroke()
    g.lineWidth = 0.8 * u
    g.strokeStyle = hexA(F.light, F.dark ? 0.12 : 0.32)
    g.beginPath()
    g.arc(X(cx), Z(cz), (r + 1.15) * u, 0, K.TAU)
    g.stroke()
  })
  g.filter = 'none'
  // 四周收回纯底色（贴图外面夹边，接得上）
  const edge = g.createRadialGradient(S / 2, S / 2, S * 0.34, S / 2, S / 2, S * 0.5)
  edge.addColorStop(0, hexA(F.base, 0))
  edge.addColorStop(1, hexA(F.base, 1))
  g.fillStyle = edge
  g.fillRect(0, 0, S, S)
  return c
}

/** 接触阴影：白色、中间不透明往外淡（材质 color 染成影子色） */
function blobCanvas() {
  const c = K.mkCanvas(128, 128)
  const g = K.ctx2d(c)
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  r.addColorStop(0, 'rgba(255,255,255,0.9)')
  r.addColorStop(0.45, 'rgba(255,255,255,0.45)')
  r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r
  g.fillRect(0, 0, 128, 128)
  return c
}

// ── 地上的字 ────────────────────────────────────────────────────────

/**
 * 字的两张图：颜色图（透明底 + 墨色字）和顺序图（黑底，第 k 个字填灰度 k / n，描粗一点盖住抗锯齿边）。
 * 小字（subtitle）当作最后一个出来的整块。
 */
function textCanvases(title, sub, fontOf, subFontOf, ink, portrait) {
  const spaced = /\s/.test(title)
  const lines = K.splitLines(title, spaced ? (portrait ? 14 : 22) : portrait ? 6 : 9)
  const TW = 2048
  const meas = K.ctx2d(K.mkCanvas(8, 8))
  const base = 520
  let px = base
  for (const ln of lines) {
    meas.font = fontOf(base)
    const w = meas.measureText(ln).width
    if (w > 0) px = Math.min(px, (base * TW * 0.95) / w)
  }
  px = Math.max(60, px)
  const lineH = px * 1.1
  let subPx = 0
  if (sub) {
    subPx = Math.max(48, px * 0.3)
    meas.font = subFontOf(subPx)
    meas.letterSpacing = `${(subPx * 0.22).toFixed(1)}px`
    const w = meas.measureText(sub).width
    if (w > TW * 0.9) subPx = Math.max(28, (subPx * TW * 0.9) / w)
    meas.letterSpacing = '0px'
  }
  const pad = px * 0.14
  const TH = Math.ceil(pad * 2 + lineH * lines.length + (sub ? subPx * 2.1 : 0))
  const cc = K.mkCanvas(TW, TH)
  const oc = K.mkCanvas(TW, TH)
  const g = K.ctx2d(cc)
  const o = K.ctx2d(oc)
  o.fillStyle = '#000'
  o.fillRect(0, 0, TW, TH)
  for (const c of [g, o]) {
    c.textAlign = 'left'
    c.textBaseline = 'middle'
  }
  const glyphs = []
  lines.forEach((ln, li) => {
    const font = fontOf(px)
    meas.font = font
    const chars = [...ln]
    const w = meas.measureText(ln).width
    const x0 = (TW - w) / 2
    const y = pad + lineH * (li + 0.5)
    chars.forEach((ch, k) => {
      if (!ch.trim()) return
      glyphs.push({ ch, x: x0 + meas.measureText(chars.slice(0, k).join('')).width, y, font })
    })
  })
  const n = glyphs.length + (sub ? 1 : 0)
  glyphs.forEach((gl, k) => {
    g.font = gl.font
    g.fillStyle = ink
    g.fillText(gl.ch, gl.x, gl.y)
    const v = Math.round((255 * k) / Math.max(1, n))
    o.font = gl.font
    o.fillStyle = `rgb(${v},${v},${v})`
    o.strokeStyle = o.fillStyle
    o.lineWidth = px * 0.08
    o.lineJoin = 'round'
    o.strokeText(gl.ch, gl.x, gl.y)
    o.fillText(gl.ch, gl.x, gl.y)
  })
  if (sub) {
    const y = pad + lineH * lines.length + subPx * 0.95
    const v = Math.round((255 * (n - 1)) / Math.max(1, n))
    for (const c of [g, o]) {
      c.font = subFontOf(subPx)
      c.letterSpacing = `${(subPx * 0.22).toFixed(1)}px`
      c.textAlign = 'center'
    }
    g.fillStyle = ink
    g.fillText(sub, TW / 2, y)
    o.fillStyle = `rgb(${v},${v},${v})`
    o.strokeStyle = o.fillStyle
    o.lineWidth = subPx * 0.3
    o.strokeText(sub, TW / 2, y)
    o.fillText(sub, TW / 2, y)
  }
  return { cc, oc, aspect: TW / TH, n }
}

// ── 低模小人 ────────────────────────────────────────────────────────

/** 所有小人共用的几何体（转轴都在关节上：大腿 / 小腿 / 手臂的几何体往下挪，绕顶端转） */
function figureGeometry() {
  const cyl = (rt, rb, h, seg, dy) => new THREE.CylinderGeometry(rt, rb, h, seg).translate(0, dy, 0)
  return {
    thigh: cyl(0.046, 0.04, 0.235, 5, -0.1175),
    shin: cyl(0.04, 0.033, 0.215, 5, -0.1075),
    shoe: new THREE.BoxGeometry(0.072, 0.045, 0.135),
    pelvis: new THREE.BoxGeometry(0.19, 0.1, 0.12),
    chest: cyl(0.118, 0.092, 0.3, 6, 0.15),
    coat: cyl(0.108, 0.155, 0.32, 6, -0.07),
    dress: cyl(0.098, 0.175, 0.27, 7, -0.05),
    neck: cyl(0.032, 0.036, 0.07, 5, 0.33),
    head: new THREE.IcosahedronGeometry(0.084, 1),
    upper: cyl(0.037, 0.031, 0.2, 5, -0.1),
    fore: cyl(0.031, 0.026, 0.17, 5, -0.085),
    hand: new THREE.IcosahedronGeometry(0.03, 0).translate(0, -0.185, 0),
    hairCap: new THREE.IcosahedronGeometry(0.092, 1),
    hairBob: new THREE.IcosahedronGeometry(0.098, 1),
    bun: new THREE.IcosahedronGeometry(0.042, 0),
    tail: new THREE.ConeGeometry(0.034, 0.16, 5).rotateX(Math.PI).translate(0, -0.08, 0),
    longBack: new THREE.BoxGeometry(0.16, 0.19, 0.05),
    beanie: new THREE.CylinderGeometry(0.072, 0.094, 0.085, 7),
    pom: new THREE.IcosahedronGeometry(0.026, 0),
    capCrown: new THREE.CylinderGeometry(0.088, 0.094, 0.05, 8),
    brim: new THREE.BoxGeometry(0.13, 0.012, 0.085),
    sunBrim: new THREE.CylinderGeometry(0.175, 0.175, 0.012, 10),
    sunCrown: new THREE.CylinderGeometry(0.072, 0.088, 0.065, 8),
    bucketBrim: new THREE.CylinderGeometry(0.105, 0.13, 0.03, 8),
    bucketCrown: new THREE.CylinderGeometry(0.08, 0.096, 0.07, 8),
    pack: new THREE.BoxGeometry(0.165, 0.2, 0.08),
    flap: new THREE.BoxGeometry(0.17, 0.05, 0.085),
    tote: new THREE.BoxGeometry(0.11, 0.13, 0.035),
    strap: new THREE.BoxGeometry(0.012, 0.22, 0.01),
    brief: new THREE.BoxGeometry(0.15, 0.105, 0.035),
    scarf: new THREE.CylinderGeometry(0.064, 0.072, 0.055, 6),
    scarfTail: new THREE.BoxGeometry(0.045, 0.14, 0.018)
  }
}

/** 抽一个小人：穿着、发型、帽子、配件、高矮胖瘦、步幅都按这个人自己的随机数 */
function makeFigure(R, setKey, G, M) {
  const S = FIGURES[setKey] || FIGURES.casual
  const mono = S.mono ? pick(R, S.mono) : null
  const col = (list) => mono || pick(R, list)
  const skin = mono || pick(R, SKIN)
  const hair = mono || pick(R, HAIR)
  const top = col(S.tops)
  const bottom = col(S.bottoms)
  const shoe = col(S.shoes)
  const p = S.p
  const kind = R() < p.dress ? 'dress' : R() < p.coat ? 'coat' : 'plain'
  const coatColor = kind === 'coat' ? col(S.coats) : top
  const forearm = kind === 'plain' && R() < p.short ? skin : kind === 'coat' ? coatColor : top
  const legColor = kind === 'dress' ? (R() < 0.5 ? skin : col(S.bottoms)) : bottom

  const root = new THREE.Group()
  const body = new THREE.Group()
  root.add(body)
  const parts = []
  const mesh = (geo, color, parent, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => {
    const m = new THREE.Mesh(geo, M(color))
    m.position.set(x, y, z)
    m.scale.set(sx, sy, sz)
    m.castShadow = true
    parent.add(m)
    parts.push(m)
    return m
  }
  const legs = [-1, 1].map((side) => {
    const hip = new THREE.Group()
    hip.position.set(side * 0.056, HIP, 0)
    body.add(hip)
    mesh(G.thigh, legColor, hip)
    const knee = new THREE.Group()
    knee.position.y = -0.235
    hip.add(knee)
    mesh(G.shin, legColor, knee)
    mesh(G.shoe, shoe, knee, 0, -0.2125, 0.024)
    return { hip, knee }
  })
  mesh(G.pelvis, kind === 'dress' ? top : kind === 'coat' ? coatColor : bottom, body, 0, HIP + 0.012, 0)
  const torso = new THREE.Group()
  torso.position.y = HIP + 0.03
  body.add(torso)
  mesh(G.chest, kind === 'coat' ? coatColor : top, torso, 0, 0, 0, 1, 1, 0.66)
  if (kind === 'coat') mesh(G.coat, coatColor, torso, 0, 0, 0, 1, 1, 0.74)
  if (kind === 'dress') mesh(G.dress, top, torso, 0, 0, 0, 1, 1, 0.8)
  mesh(G.neck, skin, torso)
  const head = new THREE.Group()
  head.position.y = 0.415
  torso.add(head)
  mesh(G.head, skin, head, 0, 0, 0, 0.95, 1.06, 0.98)

  // 发型 / 帽子
  const hairKind = pick(R, S.hairs)
  const hatKind = R() < p.hat ? pick(R, S.hats) : ''
  if (hairKind === 'short' || hairKind === 'bun' || hairKind === 'tail') mesh(G.hairCap, hair, head, 0, 0.028, -0.012, 1, 0.72, 1.03)
  if (hairKind === 'bob' || hairKind === 'long') mesh(G.hairBob, hair, head, 0, 0.012, -0.03, 1.04, 0.92, 1.04)
  if (hairKind === 'bun' && !hatKind) mesh(G.bun, hair, head, 0, 0.085, -0.045)
  if (hairKind === 'tail') {
    const t = mesh(G.tail, hair, head, 0, 0.02, -0.088)
    t.rotation.x = 0.35
  }
  if (hairKind === 'long') mesh(G.longBack, hair, head, 0, -0.085, -0.062)
  const hatColor = mono || col(S.bags)
  if (hatKind === 'beanie') {
    mesh(G.beanie, hatColor, head, 0, 0.052, -0.004)
    mesh(G.pom, mono || col(S.scarves), head, 0, 0.105, -0.004)
  } else if (hatKind === 'cap') {
    mesh(G.capCrown, hatColor, head, 0, 0.05, 0)
    mesh(G.brim, hatColor, head, 0, 0.03, 0.085)
  } else if (hatKind === 'sunhat') {
    const c = mono || pick(R, ['#e8d5a8', '#f3ead8', '#d9b77c', '#ffffff'])
    mesh(G.sunBrim, c, head, 0, 0.04, 0)
    mesh(G.sunCrown, c, head, 0, 0.075, 0)
  } else if (hatKind === 'bucket') {
    mesh(G.bucketBrim, hatColor, head, 0, 0.035, 0)
    mesh(G.bucketCrown, hatColor, head, 0, 0.075, 0)
  }

  // 手臂
  const brief = R() < p.brief
  const arms = [-1, 1].map((side) => {
    const sh = new THREE.Group()
    sh.position.set(side * 0.128, 0.27, 0)
    sh.rotation.z = side * 0.07
    torso.add(sh)
    mesh(G.upper, kind === 'coat' ? coatColor : top, sh)
    const el = new THREE.Group()
    el.position.y = -0.2
    sh.add(el)
    mesh(G.fore, forearm, el)
    mesh(G.hand, skin, el)
    if (brief && side === -1) mesh(G.brief, mono || col(S.bags), el, 0, -0.245, 0.01)
    return { sh, el, swing: brief && side === -1 ? 0.35 : 1 }
  })

  // 配件
  const bagColor = mono || col(S.bags)
  if (R() < p.pack) {
    mesh(G.pack, bagColor, torso, 0, 0.16, -0.098)
    mesh(G.flap, bagColor, torso, 0, 0.255, -0.098)
  } else if (!brief && R() < p.tote) {
    mesh(G.tote, bagColor, torso, 0.158, 0.02, -0.025)
    mesh(G.strap, bagColor, torso, 0.132, 0.16, -0.01)
    arms[1].swing = 0.55
  }
  if (R() < p.scarf) {
    const c = mono || col(S.scarves)
    mesh(G.scarf, c, torso, 0, 0.3, 0)
    mesh(G.scarfTail, c, torso, 0.035, 0.215, 0.07)
  }

  const scale = K.lerp(0.9, 1.07, R())
  root.scale.setScalar(scale)
  body.scale.x = K.lerp(0.93, 1.12, R())
  const amp = K.lerp(0.36, 0.46, R())
  const legLen = 0.47 * scale
  return {
    root,
    body,
    torso,
    head,
    legs,
    arms,
    parts,
    scale,
    amp,
    // 一个步态周期（左右各一步）走多远：腿长 × 摆幅算出来，脚不打滑
    stride: 4 * legLen * Math.sin(amp),
    phase0: R() * K.TAU
  }
}

/** 按走过的距离摆姿势；mov 0..1（0 = 站定：腿直、手垂下，只有一点呼吸的晃动） */
function poseFigure(f, dist, mov, t) {
  const amp = f.amp * mov
  const ph = (dist / Math.max(0.1, f.stride)) * K.TAU + f.phase0
  const s = Math.sin(ph)
  const c = Math.cos(ph)
  f.legs[0].hip.rotation.x = -s * amp
  f.legs[1].hip.rotation.x = s * amp
  f.legs[0].knee.rotation.x = (Math.max(0, c) * 1.25 + 0.06) * amp
  f.legs[1].knee.rotation.x = (Math.max(0, -c) * 1.25 + 0.06) * amp
  f.arms[0].sh.rotation.x = s * amp * 0.95 * f.arms[0].swing
  f.arms[1].sh.rotation.x = -s * amp * 0.95 * f.arms[1].swing
  f.arms[0].el.rotation.x = -0.22 - 0.45 * amp * Math.max(0, -s) * f.arms[0].swing
  f.arms[1].el.rotation.x = -0.22 - 0.45 * amp * Math.max(0, s) * f.arms[1].swing
  const idle = 1 - mov
  f.body.position.y = 0.014 * (amp / 0.42) * Math.cos(2 * ph) + idle * 0.004 * Math.sin(t * 1.7 + f.phase0)
  f.torso.rotation.y = s * 0.14 * amp
  f.torso.rotation.z = s * 0.035 * mov + idle * 0.014 * Math.sin(t * 0.9 + f.phase0)
  f.torso.rotation.x = 0.05 * mov
  f.head.rotation.y = -s * 0.1 * amp + idle * 0.12 * Math.sin(t * 0.6 + f.phase0 * 2)
}

// ── 入口 ───────────────────────────────────────────────────────────

export async function buildWalk(ctx) {
  const { A, plan, media, seed, env } = ctx
  const cfg = ctx.cfg
  const P = ctx.P
  const portrait = A < 1
  // 标题印在地上，不要屏幕上那一层
  ctx.titleMode = 'none'
  const F = FLOORS[String(cfg.floor)] || FLOORS.peach
  const crowd = String(cfg.crowd || 'forward')
  const figureSet = FIGURES[String(cfg.figure)] ? String(cfg.figure) : 'casual'
  const reveal = String(cfg.reveal || 'static')
  const shot = String(cfg.shot || 'high')
  const finale = cfg.finale === 'fill' && media.length ? 'fill' : 'hold'
  const total = Number(plan.total) || 7
  const B = plan.beats
  const TB = B.text || { at: 0, end: 0 }
  const fin = B.finale || { at: total, end: total }

  // VSM：软阴影（模糊过的阴影图），小人的影子像参考那种散开的软影
  ctx.renderer.shadowMap.type = THREE.VSMShadowMap

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(F.base)
  scene.environment = env
  scene.environmentIntensity = F.dark ? 0.1 : 0.3

  // ── 取景：竖屏宽约 2.6 个人高、横屏高约 3.4 个人高（人潮拉远 1.75 倍）──
  const vfov = 26
  const tanH = Math.tan((vfov / 2) * K.DEG)
  const zoom = crowd === 'crowd' ? 1.75 : crowd === 'gather' || crowd === 'loop' ? 1.18 : 1
  const Vh = (portrait ? 2.6 / A : 3.4) * zoom
  const Wv = Vh * A
  const dist0 = Vh / 2 / tanH
  const pitch0 = shot === 'top' ? 88.5 : shot === 'track' ? 46 : 52
  const camera = new THREE.PerspectiveCamera(vfov, A, 0.2, 600)
  camera.rotation.order = 'YXZ'
  scene.add(camera)
  scene.fog = new THREE.Fog(F.base, dist0 * 2.2, dist0 * 6)

  // 主镜头看到的地面范围（目标点在原点）：上沿 zTop（负）、下沿 zBottom（正）
  const p0 = pitch0 * K.DEG
  const h0 = dist0 * Math.sin(p0)
  const back0 = dist0 * Math.cos(p0)
  const zAt = (dep) => back0 - h0 / Math.tan(dep)
  const zBottom = zAt(p0 + (vfov / 2) * K.DEG)
  const zTop = zAt(p0 - (vfov / 2) * K.DEG)

  // ── 地面 ──
  const span = 36
  const floorTex = K.canvasTex(floorCanvas(F, seed, span))
  const FS = 400
  floorTex.wrapS = THREE.ClampToEdgeWrapping
  floorTex.wrapT = THREE.ClampToEdgeWrapping
  floorTex.repeat.set(FS / span, FS / span)
  floorTex.offset.set(0.5 - FS / span / 2, 0.5 - FS / span / 2)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(FS, FS).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: floorTex, toneMapped: false }))
  scene.add(floor)

  // ── 字 ──
  const title = String(P.title || '').trim()
  const sub = String(P.subtitle || '').trim()
  const fontKey = K.FONT_STACKS[P.font] ? P.font : ''
  const MUSEUM = '"Cormorant Garamond","Noto Serif SC","Source Han Serif SC","SimSun",serif'
  const fontOf = (px) => (fontKey ? K.fontCss(fontKey, px) : `500 ${px.toFixed(1)}px ${MUSEUM}`)
  const subFontOf = (px) => (fontKey ? K.fontCss('sans', px, 500) : `500 ${px.toFixed(1)}px ${MUSEUM}`)
  if (document.fonts && typeof document.fonts.load === 'function') {
    const txt = `${title}${sub}` || 'A'
    const fams = fontKey ? [fontOf(64), subFontOf(64)] : ['500 64px "Cormorant Garamond"', '500 64px "Noto Serif SC"']
    await Promise.all(fams.map((f) => document.fonts.load(f, txt).catch(() => null)))
  }
  const ink = typeof P.colors?.title === 'string' && /^#[0-9a-f]{6}$/i.test(P.colors.title) ? P.colors.title : F.ink
  const inkAlpha = F.dark ? 0.9 : 0.86
  const tc = textCanvases(title || ' ', sub, fontOf, subFontOf, ink, portrait)
  let textW = Wv * (portrait ? (crowd === 'gather' || crowd === 'loop' ? 0.68 : 0.8) : 0.58)
  let textH = textW / tc.aspect
  const maxH = (zBottom - zTop) * 0.42
  if (textH > maxH) {
    textW *= maxH / textH
    textH = maxH
  }
  const textTex = K.canvasTex(tc.cc)
  const orderTex = K.canvasTex(tc.oc, { color: false, mip: false, aniso: 1 })
  const U = { uOrder: { value: orderTex }, uReveal: { value: 1 }, uSoft: { value: SOFT }, uMode: { value: 0 } }
  const textMat = new THREE.MeshBasicMaterial({ map: textTex, transparent: true, opacity: inkAlpha, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  textMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U)
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uOrder;\nuniform float uReveal;\nuniform float uSoft;\nuniform float uMode;')
      .replace(
        '#include <map_fragment>',
        [
          '#include <map_fragment>',
          'if (uMode > 0.5) {',
          '  float ord = uMode > 1.5 ? vMapUv.x : texture2D(uOrder, vMapUv).r;',
          '  diffuseColor.a *= smoothstep(ord, ord + uSoft, uReveal);',
          '}'
        ].join('\n')
      )
  }
  const textMesh = new THREE.Mesh(new THREE.PlaneGeometry(textW, textH).rotateX(-Math.PI / 2), textMat)
  textMesh.position.set(0, 0.004, 0)
  textMesh.renderOrder = 1
  scene.add(textMesh)

  // ── 影子层 + 灯 ──
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2),
    new THREE.ShadowMaterial({ color: new THREE.Color(F.shadow), opacity: F.dark ? 0.55 : 0.3, depthWrite: false })
  )
  shadowPlane.position.y = 0.006
  shadowPlane.receiveShadow = true
  shadowPlane.renderOrder = 2
  scene.add(shadowPlane)

  const trackShift = shot === 'track' ? Wv * 0.62 : 0
  const SB = Math.max(Wv, zBottom - zTop) * 0.75 + 1.4 + trackShift
  scene.add(new THREE.HemisphereLight(F.dark ? '#8890a8' : '#fff8f0', F.base, F.dark ? 0.35 : 1.25))
  const key = new THREE.DirectionalLight(F.dark ? '#c8d0ff' : '#fff2e2', F.dark ? 0.3 : 2.4)
  key.position.set(4.2 - trackShift * 0.5, 6.4, -1.6)
  key.target.position.set(-trackShift * 0.5, 0, 0)
  // 夜色也用这盏投影（ShadowMaterial 的影子深浅不看灯多亮；聚光灯投 VSM 影子会出方块印子）
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.radius = 14
  key.shadow.blurSamples = 24
  key.shadow.bias = -0.0004
  const sc = key.shadow.camera
  sc.left = -SB
  sc.right = SB
  sc.top = SB
  sc.bottom = -SB
  sc.near = 0.5
  sc.far = 40
  scene.add(key, key.target)
  const fillLight = new THREE.DirectionalLight('#ffffff', F.dark ? 0.08 : 0.6)
  fillLight.position.set(-3, 3.5, 5)
  scene.add(fillLight)
  if (F.dark) {
    // 夜色：一盏顶光，照到的地方和人都亮，走出光圈就暗下去
    const spot = new THREE.SpotLight('#ffe2b8', 7, 0, 0.25, 0.75, 0)
    spot.position.set(0, 8, -0.1)
    spot.target.position.set(0, 0, -0.1)
    scene.add(spot, spot.target)
  }

  // ── 小人 ──
  const G = figureGeometry()
  const matCache = new Map()
  const M = (color) => {
    let m = matCache.get(color)
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: 0.78, metalness: 0, flatShading: true, envMapIntensity: 0.6 })
      matCache.set(color, m)
    }
    return m
  }
  const blobTex = K.canvasTex(blobCanvas(), { mip: false })
  const blobGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const blobMat = new THREE.MeshBasicMaterial({ map: blobTex, color: new THREE.Color(F.shadow), transparent: true, opacity: F.dark ? 0.6 : 0.42, depthWrite: false, toneMapped: false })

  const R = K.rng(seed * 7 + 13)
  const region = {
    x0: -Wv / 2 - trackShift,
    x1: Wv / 2,
    z0: zTop,
    z1: zBottom
  }
  if (shot === 'push') {
    region.x0 *= 1.2
    region.x1 *= 1.2
    region.z0 *= 1.15
    region.z1 *= 1.15
  }
  const tm = total / 2
  /** 直线走：tm 时刻在 (xm, zm)，朝 h 走（h = 0 朝镜头，π 往前 / 往画面上方） */
  const straight = (xm, zm, h, v, d0) => (t) => {
    const d = v * (t - tm)
    return { x: xm + Math.sin(h) * d, z: zm + Math.cos(h) * d, h, dist: d0 + v * t, mov: 1 }
  }
  const paths = []
  /** 跟已经排好的人全程保持 minD 以上的距离 */
  const clear = (path, minD) => {
    for (let t = -0.4; t <= total + 0.4; t += 0.2) {
      const a = path(t)
      for (const q of paths) {
        const b = q(t)
        if (Math.hypot(a.x - b.x, a.z - b.z) < minD) return false
      }
    }
    return true
  }
  const place = (make, minD, tries = 40) => {
    let path = make()
    for (let k = 0; k < tries && !clear(path, minD); k += 1) path = make()
    paths.push(path)
    return path
  }
  const rx = (a, b) => K.lerp(region.x0 + a, region.x1 - b, R())
  const rz = (a, b) => K.lerp(region.z0 + a, region.z1 - b, R())
  const speed = () => K.lerp(0.42, 0.62, R())
  let hero = null

  if (crowd === 'forward' || crowd === 'crowd' || crowd === 'cross') {
    const n = crowd === 'crowd' ? (portrait ? 22 : 32) : crowd === 'cross' ? (portrait ? 7 : 10) : portrait ? 6 : 9
    const count = Math.round(n * (shot === 'track' ? 1.5 : 1))
    const minD = crowd === 'crowd' ? 0.34 : 0.42
    for (let i = 0; i < count; i += 1) {
      if (i === 0 && crowd !== 'cross') {
        // 第一个人正好在中间那一刻踩过字
        hero = place(() => straight((R() - 0.5) * textW * 0.4, 0.05, Math.PI + (R() - 0.5) * 0.35, speed(), R() * 3), minD)
        continue
      }
      place(() => {
        let h = crowd === 'cross' ? R() * K.TAU : Math.PI + (R() - 0.5) * (crowd === 'crowd' ? 0.7 : 0.9)
        if (crowd !== 'cross' && R() < (crowd === 'crowd' ? 0.35 : 0.18)) h += Math.PI
        const lane = (i - 0.5 + R()) / Math.max(1, count - 1)
        const xm = crowd === 'cross' ? rx(0.2, 0.2) : K.lerp(region.x0 + 0.25, region.x1 - 0.25, K.clamp01(lane))
        return straight(xm, rz(0.5, 0.3), h, speed(), R() * 3)
      }, minD)
    }
  } else if (crowd === 'parade') {
    const n = portrait ? 7 : 9
    const v = portrait ? 0.5 : 0.62
    const gap = 0.48
    const lead0 = K.lerp(region.x0, region.x1, 0.35)
    const amp = Math.min(0.35, textH * 0.6)
    const fr = K.TAU / (Wv * 1.1)
    const zc = textH * 0.05
    const ph = R() * K.TAU
    for (let k = 0; k < n; k += 1) {
      paths.push((t) => {
        const s = lead0 + v * t - k * gap
        const dzds = amp * fr * Math.cos(s * fr + ph)
        return { x: s, z: zc + amp * Math.sin(s * fr + ph), h: Math.atan2(1, dzds), dist: s + 40, mov: 1 }
      })
    }
  } else if (crowd === 'gather') {
    // 从外面走过来，停在字的上沿和两边（不挡字），转身看字
    const ex = textW / 2 + 0.38
    const ez = textH / 2 + 0.45
    // 上沿一排 + 两头各一个站在字的左右（x 在字外面，不挡字）
    const angles = [196, 228, 258, 288, 318, 346, 164, 16]
    const tau = 0.6
    angles.forEach((deg, k) => {
      const a = (deg + (R() - 0.5) * 8) * K.DEG
      const E = [Math.cos(a) * ex, Math.sin(a) * ez]
      const out = Math.atan2(E[0], E[1]) + (R() - 0.5) * 0.5
      const v = K.lerp(0.5, 0.65, R())
      const ta = K.lerp(total * 0.36, Math.max(total * 0.4, TB.at + 0.5), k / (angles.length - 1)) + (R() - 0.5) * 0.2
      const Dt = v * Math.max(0.2, ta - tau / 2)
      const S = [E[0] + Math.sin(out) * Dt, E[1] + Math.cos(out) * Dt]
      const hWalk = Math.atan2(E[0] - S[0], E[1] - S[1])
      const hFace = Math.atan2(-E[0], -E[1])
      const t1 = ta - tau
      const d0 = R() * 3
      paths.push((t) => {
        let d
        let mov
        if (t <= t1) {
          d = v * t
          mov = 1
        } else if (t <= ta) {
          const q = t - t1
          d = v * t1 + v * q - (v * q * q) / (2 * tau)
          mov = 1 - q / tau
        } else {
          d = Dt
          mov = 0
        }
        const k2 = Math.min(1, d / Math.max(1e-6, Dt))
        const h = lerpAngle(hWalk, hFace, K.smooth(K.seg(t, ta - 0.15, ta + 0.7)))
        return { x: K.lerp(S[0], E[0], k2), z: K.lerp(S[1], E[1], k2), h, dist: d0 + d, mov: Math.max(0, mov) }
      })
    })
  } else if (crowd === 'loop') {
    const n = 7
    const ex = textW / 2 + 0.32
    const ez = textH / 2 + 0.42
    const v = 0.5
    const w = v / ((ex + ez) / 2)
    for (let k = 0; k < n; k += 1) {
      const th0 = (k / n) * K.TAU + (R() - 0.5) * 0.3
      const d0 = R() * 3
      paths.push((t) => {
        const th = th0 + w * t
        return { x: Math.cos(th) * ex, z: Math.sin(th) * ez, h: Math.atan2(-Math.sin(th) * ex, Math.cos(th) * ez), dist: d0 + v * t, mov: 1 }
      })
    }
  } else {
    // lone：一个人。字跟着人显出来（wipe）时他沿着字的上沿从左走到右；否则从画面下方往前走、踩过整行字
    if (reveal === 'wipe') {
      const dur = Math.max(0.5, TB.end - TB.at)
      const v = textW / dur
      const z = -(textH / 2) - 0.17
      const xl = -textW / 2
      hero = (t) => ({ x: xl + (t - TB.at) * v, z, h: Math.PI / 2, dist: 5 + v * t, mov: 1 })
    } else {
      const z0 = Math.min(zBottom - 0.2, 1.9)
      const v = K.clamp(z0 / (0.5 * total), 0.4, 0.75)
      const x = (R() - 0.5) * textW * 0.25
      hero = (t) => ({ x, z: z0 - v * t, h: Math.PI, dist: 5 + v * t, mov: 1 })
    }
    paths.push(hero)
    for (let k = 0; k < 2; k += 1) {
      place(() => straight(rx(0.3, 0.3), K.lerp(region.z0 + 0.3, region.z0 + 1.1, R()), (R() < 0.5 ? 1 : -1) * Math.PI * 0.5 + (R() - 0.5) * 0.4, speed(), R() * 3), 0.5)
    }
  }
  if (!hero) hero = paths[0]

  const walkers = paths.map((path, i) => {
    const f = makeFigure(K.rng(seed * 31 + 1000 + i * 7919), figureSet, G, M)
    scene.add(f.root)
    const blob = new THREE.Mesh(blobGeo, blobMat)
    blob.renderOrder = 3
    blob.scale.set(0.42 * f.scale, 1, 0.55 * f.scale)
    scene.add(blob)
    return { path, f, blob }
  })

  // ── 镜头 ──
  const hfovTan = tanH * A
  const distFill = (textW * 0.55) / (2 * hfovTan)
  function setCam(tx, tz, pitchDeg, dist, yawDeg, ty) {
    const p = pitchDeg * K.DEG
    const y = yawDeg * K.DEG
    camera.position.set(tx + Math.sin(y) * Math.cos(p) * dist, ty + Math.sin(p) * dist, tz + Math.cos(y) * Math.cos(p) * dist)
    camera.rotation.set(-p, y, 0, 'YXZ')
    camera.updateMatrixWorld()
  }
  function shotPose(t) {
    const k = K.seg(t, 0, total)
    const sway = K.noise1(t * 0.35, seed) * 0.8
    if (shot === 'top') return { tx: 0, tz: 0, ty: 0, pitch: 88.5, dist: dist0 * K.lerp(1.03, 0.97, K.smooth(k)), yaw: K.lerp(-7, 3, K.easeInOut(k)) }
    if (shot === 'track') return { tx: K.lerp(-trackShift, 0, K.easeInOut(K.seg(t, 0, total * 0.85))), tz: 0, ty: 0, pitch: 46, dist: dist0, yaw: sway }
    if (shot === 'push') {
      const e = K.easeInOut(K.seg(t, 0, total * 0.9))
      return { tx: 0, tz: K.lerp(0.4, 0, e), ty: 0, pitch: K.lerp(46, 55, e), dist: dist0 * K.lerp(1.32, 0.95, e), yaw: sway }
    }
    if (shot === 'crane') {
      const r = K.easeInOut(K.seg(t, 0, total * 0.55))
      const hp = hero(t)
      return { tx: K.lerp(hp.x, 0, r), tz: K.lerp(hp.z, 0, r), ty: K.lerp(0.45, 0, r), pitch: K.lerp(13, 52, r), dist: K.lerp(dist0 * 0.34, dist0, r), yaw: K.lerp(10, 0, r) + sway }
    }
    let tx = 0
    let tz = K.lerp(0.3, -0.25, K.smooth(k))
    if (crowd === 'lone') {
      const hp = hero(t)
      // 跟一点点（字占了大半个画面宽，跟多了字的一头会出画）
      if (reveal === 'wipe') tx = K.clamp(hp.x * 0.12, -Wv * 0.05, Wv * 0.05)
      else tz = hp.z * 0.45
    }
    return { tx, tz, ty: 0, pitch: pitch0, dist: dist0 * K.lerp(1.04, 0.98, k), yaw: sway * 1.2 }
  }
  function camPose(t) {
    const s = shotPose(t)
    if (finale === 'fill' && t > fin.at) {
      // 结尾：俯冲到字的正上方、推进去（最后几帧第一个素材铺满）
      const e = K.easeInOut(K.seg(t, fin.at, fin.end))
      const from = shotPose(fin.at)
      setCam(K.lerp(from.tx, 0, e), K.lerp(from.tz, 0, e), K.lerp(from.pitch, 89.3, e), K.lerp(from.dist, distFill, e), K.lerp(from.yaw, 0, e), K.lerp(from.ty, 0, e))
      return
    }
    setCam(s.tx, s.tz, s.pitch, s.dist, s.yaw, s.ty)
  }

  // ── 交接：第一个素材整屏（不受光、不调色）──
  let hand = null
  if (finale === 'fill') {
    const hH = 2 * tanH
    hand = K.fullscreenPlane(hH * A, hH, K.mediaTex(media[0], A))
    hand.position.set(0, 0, -1)
    hand.material.depthTest = false
    camera.add(hand)
  }

  function update(t) {
    camPose(t)
    for (const w of walkers) {
      const s = w.path(t)
      w.f.root.position.set(s.x, 0, s.z)
      w.f.root.rotation.y = s.h
      poseFigure(w.f, s.dist, s.mov, t)
      w.blob.position.set(s.x, 0.009, s.z)
      w.blob.rotation.y = s.h
    }
    // 字
    const tk = TB.end > TB.at ? K.seg(t, TB.at, TB.end) : 1
    if (reveal === 'ink') {
      U.uMode.value = 1
      U.uReveal.value = tk * (1 + SOFT)
      textMat.opacity = inkAlpha
    } else if (reveal === 'wipe') {
      U.uMode.value = 2
      if (crowd === 'lone') {
        const hp = hero(t)
        U.uReveal.value = K.clamp((hp.x + textW / 2) / textW + 0.03, 0, 1 + SOFT)
      } else U.uReveal.value = tk * (1 + SOFT)
      textMat.opacity = inkAlpha
    } else if (reveal === 'fade') {
      U.uMode.value = 0
      const e = K.smooth(tk)
      textMat.opacity = inkAlpha * e
      const s = K.lerp(1.04, 1, K.easeOut(tk))
      textMesh.scale.set(s, 1, s)
    } else {
      U.uMode.value = 0
      textMat.opacity = inkAlpha
    }
    let end = 0
    if (hand) {
      const d = fin.end - fin.at
      hand.material.opacity = K.easeInOut(K.seg(t, fin.at + d * 0.55, fin.end))
      hand.visible = hand.material.opacity > 0.001
      end = K.seg(t, fin.at + d * 0.4, fin.end)
    }
    return { vignette: (F.dark ? 0.55 : 0.24) * (1 - end), grain: 0.022 * (1 - end) }
  }
  return { scene, camera, update }
}
