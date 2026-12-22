/**
 * intro3d-cards.js —— 扑克牌：真扑克（圆角薄片、四角数字 + 花色、点数牌按标准位置排花、JQK 人头牌、牌背格纹、覆膜反光），台面阴影。
 *
 * 牌面两套：普通牌面（第一次亮相）和素材牌面（四角数字花色照旧，中间换成圆角素材）。扇形类：展开 → 合上 → 整叠翻一圈（背面朝镜头那一刻换面）
 * → 再展开就是素材；发牌类：背面朝上摆好，翻开就是素材。结尾可以抽一张飞向镜头、素材铺满（最后几帧是素材原样整屏）。
 *
 * 世界：台面在 z = 0（朝镜头），镜头在 z ≈ D 正对。扇形悬在台面上方一点（影子落在台面上）。
 */
import * as THREE from 'three'
import * as K from './intro3d-kit.js'

const RED = '#c0182a'
const BLACK = '#17171a'
const RANKS = ['A', 'K', 'Q', 'J', '10', '9', '8', '7', '6', '5', '4', '3', '2']
const PIPS = {
  2: [[0.5, 0], [0.5, 1]],
  3: [[0.5, 0], [0.5, 0.5], [0.5, 1]],
  4: [[0.22, 0], [0.78, 0], [0.22, 1], [0.78, 1]],
  5: [[0.22, 0], [0.78, 0], [0.5, 0.5], [0.22, 1], [0.78, 1]],
  6: [[0.22, 0], [0.78, 0], [0.22, 0.5], [0.78, 0.5], [0.22, 1], [0.78, 1]],
  7: [[0.22, 0], [0.78, 0], [0.5, 0.25], [0.22, 0.5], [0.78, 0.5], [0.22, 1], [0.78, 1]],
  8: [[0.22, 0], [0.78, 0], [0.5, 0.25], [0.22, 0.5], [0.78, 0.5], [0.5, 0.75], [0.22, 1], [0.78, 1]],
  9: [[0.22, 0], [0.78, 0], [0.22, 1 / 3], [0.78, 1 / 3], [0.5, 0.5], [0.22, 2 / 3], [0.78, 2 / 3], [0.22, 1], [0.78, 1]],
  10: [[0.22, 0], [0.78, 0], [0.5, 1 / 6], [0.22, 1 / 3], [0.78, 1 / 3], [0.22, 2 / 3], [0.78, 2 / 3], [0.5, 5 / 6], [0.22, 1], [0.78, 1]]
}
const BACKS = {
  red: { fill: '#b31d2b', line: 'rgba(255,255,255,0.35)', edge: '#ffffff', ink: '#fbe9d6' },
  blue: { fill: '#1f3d8a', line: 'rgba(255,255,255,0.33)', edge: '#ffffff', ink: '#e4ecff' },
  'black-gold': { fill: '#121113', line: 'rgba(214,176,98,0.55)', edge: '#d9b46a', ink: '#e7c47c' },
  green: { fill: '#17513a', line: 'rgba(255,255,255,0.3)', edge: '#f4efe2', ink: '#e8f3e8' },
  purple: { fill: '#4a2466', line: 'rgba(255,255,255,0.32)', edge: '#f2ecf8', ink: '#efe2ff' }
}

/** 第 i 张牌是什么（点数、花色） */
function deckOf(n, suits) {
  const out = []
  if (suits === 'royal') {
    const r = ['10', 'J', 'Q', 'K', 'A']
    for (let i = 0; i < n; i += 1) out.push({ rank: r[i % 5], suit: 'H' })
    return out
  }
  const mix = ['S', 'H', 'C', 'D']
  for (let i = 0; i < n; i += 1) {
    const suit = suits === 'spades' ? 'S' : suits === 'hearts' ? 'H' : mix[i % 4]
    out.push({ rank: RANKS[i % RANKS.length], suit })
  }
  return out
}

function drawIndex(g, w, h, card) {
  const col = card.suit === 'H' || card.suit === 'D' ? RED : BLACK
  const px = w * (card.rank === '10' ? 0.135 : 0.16)
  const one = () => {
    g.fillStyle = col
    g.font = `700 ${px}px "Noto Serif SC","Cormorant Garamond","Times New Roman",serif`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(card.rank, w * 0.095, h * 0.085)
    K.suitPath(g, card.suit, w * 0.095, h * 0.165, w * 0.1)
  }
  one()
  g.save()
  g.translate(w, h)
  g.rotate(Math.PI)
  one()
  g.restore()
}

function drawCourt(g, w, h, card) {
  const col = card.suit === 'H' || card.suit === 'D' ? RED : BLACK
  const x0 = w * 0.19
  const y0 = h * 0.12
  const fw = w * 0.62
  const fh = h * 0.76
  g.fillStyle = '#fbf3dc'
  g.fillRect(x0, y0, fw, fh)
  const half = () => {
    // 上半身：皇冠、脸、衣服（色块 + 纹样），下半是它转 180°
    const cx = x0 + fw * 0.5
    const top = y0
    g.save()
    g.beginPath()
    g.rect(x0, y0, fw, fh / 2)
    g.clip()
    g.fillStyle = '#2b4ea0'
    g.fillRect(x0, top + fh * 0.3, fw, fh * 0.2)
    g.fillStyle = col
    g.beginPath()
    g.moveTo(cx - fw * 0.36, top + fh * 0.5)
    g.lineTo(cx - fw * 0.22, top + fh * 0.27)
    g.lineTo(cx + fw * 0.22, top + fh * 0.27)
    g.lineTo(cx + fw * 0.36, top + fh * 0.5)
    g.fill()
    g.fillStyle = '#e8b631'
    for (let k = -2; k <= 2; k += 1) g.fillRect(cx + k * fw * 0.08 - fw * 0.015, top + fh * 0.3, fw * 0.03, fh * 0.2)
    g.fillStyle = '#f3d6b3'
    g.beginPath()
    g.ellipse(cx, top + fh * 0.2, fw * 0.12, fh * 0.075, 0, 0, K.TAU)
    g.fill()
    g.strokeStyle = BLACK
    g.lineWidth = w * 0.006
    g.stroke()
    g.fillStyle = BLACK
    g.beginPath()
    g.arc(cx - fw * 0.04, top + fh * 0.19, w * 0.008, 0, K.TAU)
    g.arc(cx + fw * 0.04, top + fh * 0.19, w * 0.008, 0, K.TAU)
    g.fill()
    if (card.rank === 'K' || card.rank === 'Q') {
      g.fillStyle = '#e8b631'
      g.beginPath()
      g.moveTo(cx - fw * 0.14, top + fh * 0.13)
      for (let k = 0; k <= 4; k += 1) {
        g.lineTo(cx - fw * 0.14 + (k * fw * 0.28) / 4, top + fh * (k % 2 ? 0.1 : 0.05))
      }
      g.lineTo(cx + fw * 0.14, top + fh * 0.13)
      g.closePath()
      g.fill()
      g.strokeStyle = BLACK
      g.stroke()
    } else {
      g.fillStyle = col
      g.fillRect(cx - fw * 0.13, top + fh * 0.08, fw * 0.26, fh * 0.05)
    }
    g.font = `900 ${w * 0.17}px "Noto Serif SC","Cormorant Garamond",serif`
    g.fillStyle = col
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(card.rank, x0 + fw * 0.16, top + fh * 0.1)
    K.suitPath(g, card.suit, x0 + fw * 0.84, top + fh * 0.1, w * 0.1)
    g.restore()
  }
  half()
  g.save()
  g.translate(w, h)
  g.rotate(Math.PI)
  half()
  g.restore()
  g.strokeStyle = col
  g.lineWidth = w * 0.008
  g.strokeRect(x0, y0, fw, fh)
  g.strokeStyle = '#d7a93a'
  g.lineWidth = w * 0.004
  g.strokeRect(x0 + w * 0.012, y0 + w * 0.012, fw - w * 0.024, fh - w * 0.024)
  g.beginPath()
  g.moveTo(x0, y0 + fh / 2)
  g.lineTo(x0 + fw, y0 + fh / 2)
  g.stroke()
}

function paper(g, w, h, seed) {
  g.fillStyle = '#fbfaf5'
  g.fillRect(0, 0, w, h)
  for (let i = 0; i < 500; i += 1) {
    g.fillStyle = `rgba(120,110,90,${0.02 + K.hash(i, seed, 13) * 0.03})`
    g.fillRect(K.hash(i, seed, 14) * w, K.hash(i, seed, 15) * h, 1.5, 1.5)
  }
}

/** 普通牌面 */
function faceCanvas(card, w, h, seed) {
  const c = K.mkCanvas(w, h)
  const g = K.ctx2d(c)
  paper(g, w, h, seed)
  drawIndex(g, w, h, card)
  const col = card.suit === 'H' || card.suit === 'D' ? RED : BLACK
  g.fillStyle = col
  if (card.rank === 'A') {
    K.suitPath(g, card.suit, w / 2, h / 2, w * (card.suit === 'S' ? 0.46 : 0.36))
    if (card.suit === 'S') {
      g.strokeStyle = col
      g.lineWidth = w * 0.006
      g.beginPath()
      g.arc(w / 2, h / 2, w * 0.33, 0, K.TAU)
      g.stroke()
    }
  } else if (card.rank === 'K' || card.rank === 'Q' || card.rank === 'J') drawCourt(g, w, h, card)
  else {
    const n = Number(card.rank)
    const pts = PIPS[n] || PIPS[2]
    const px0 = w * 0.24
    const px1 = w * 0.76
    const py0 = h * 0.17
    const py1 = h * 0.83
    for (const [u, v] of pts) {
      const x = px0 + (px1 - px0) * u
      const y = py0 + (py1 - py0) * v
      g.save()
      g.translate(x, y)
      if (v > 0.5) g.rotate(Math.PI)
      K.suitPath(g, card.suit, 0, 0, w * 0.17)
      g.restore()
    }
  }
  return c
}

/** 素材牌面：四角照旧，中间一块圆角素材 */
const MEDIA_RECT = { x0: 0.18, y0: 0.1, x1: 0.82, y1: 0.9 }
function mediaFace(card, m, w, h, seed, c0) {
  const c = c0 || K.mkCanvas(w, h)
  const g = K.ctx2d(c)
  paper(g, w, h, seed)
  drawIndex(g, w, h, card)
  const col = card.suit === 'H' || card.suit === 'D' ? RED : BLACK
  const x = w * MEDIA_RECT.x0
  const y = h * MEDIA_RECT.y0
  const mw = w * (MEDIA_RECT.x1 - MEDIA_RECT.x0)
  const mh = h * (MEDIA_RECT.y1 - MEDIA_RECT.y0)
  const r = w * 0.05
  g.save()
  g.beginPath()
  g.roundRect(x, y, mw, mh, r)
  g.clip()
  K.drawCover(g, m.video && m.video.readyState >= 2 ? m.video : m.still, x, y, mw, mh, m.focus)
  g.restore()
  g.strokeStyle = col
  g.lineWidth = w * 0.007
  g.beginPath()
  g.roundRect(x, y, mw, mh, r)
  g.stroke()
  return c
}

function backCanvas(key, w, h, seed) {
  const B = BACKS[key] || BACKS.red
  const c = K.mkCanvas(w, h)
  const g = K.ctx2d(c)
  g.fillStyle = B.edge === '#ffffff' ? '#fbfaf5' : '#151416'
  g.fillRect(0, 0, w, h)
  const m = w * 0.06
  g.fillStyle = B.fill
  g.beginPath()
  g.roundRect(m, m, w - 2 * m, h - 2 * m, w * 0.03)
  g.fill()
  g.save()
  g.beginPath()
  g.roundRect(m, m, w - 2 * m, h - 2 * m, w * 0.03)
  g.clip()
  // 菱形格纹
  g.strokeStyle = B.line
  g.lineWidth = w * 0.006
  const s = w * 0.07
  for (let k = -h; k < w + h; k += s) {
    g.beginPath()
    g.moveTo(k, 0)
    g.lineTo(k + h, h)
    g.moveTo(k + h, 0)
    g.lineTo(k, h)
    g.stroke()
  }
  // 小圆点
  g.fillStyle = B.line
  for (let y = m + s / 2; y < h; y += s) {
    for (let x = m + s / 2; x < w; x += s) {
      g.beginPath()
      g.arc(x, y, w * 0.007, 0, K.TAU)
      g.fill()
    }
  }
  g.restore()
  g.strokeStyle = B.ink
  g.lineWidth = w * 0.008
  g.beginPath()
  g.roundRect(m + w * 0.025, m + w * 0.025, w - 2 * m - w * 0.05, h - 2 * m - w * 0.05, w * 0.02)
  g.stroke()
  // 中间的徽章
  g.fillStyle = B.fill
  g.beginPath()
  g.ellipse(w / 2, h / 2, w * 0.2, h * 0.13, 0, 0, K.TAU)
  g.fill()
  g.strokeStyle = B.ink
  g.lineWidth = w * 0.01
  g.stroke()
  g.lineWidth = w * 0.004
  g.beginPath()
  g.ellipse(w / 2, h / 2, w * 0.17, h * 0.105, 0, 0, K.TAU)
  g.stroke()
  g.fillStyle = B.ink
  g.font = `700 ${w * 0.11}px "Cormorant Garamond","Noto Serif SC",serif`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText('KB', w / 2, h / 2 + w * 0.005)
  for (let i = 0; i < 4; i += 1) K.suitPath(g, ['S', 'H', 'C', 'D'][i], w / 2 + Math.cos((i * K.TAU) / 4) * w * 0.27, h / 2 + Math.sin((i * K.TAU) / 4) * h * 0.2, w * 0.05)
  void seed
  return c
}

export async function buildCards(ctx) {
  const { A, plan, media, seed, env, fov, D } = ctx
  const cfg = ctx.cfg
  const portrait = A < 1
  const seq = String(cfg.seq || 'fan')
  const finale = String(cfg.finale || 'hold')
  const n = K.clamp(Math.round(Number(cfg.count) || 5), 3, 13)
  const fanLike = Boolean(plan.beats.open1)
  ctx.titleMode = 'rise'
  ctx.titlePos = fanLike ? 'upper' : seq === 'carousel' ? 'upper' : 'lower'

  const scene = new THREE.Scene()
  scene.environment = env
  scene.environmentIntensity = 0.35
  scene.background = new THREE.Color('#0b0b0c')
  const camera = new THREE.PerspectiveCamera(fov, A, 0.02, 80)
  scene.add(camera)
  const key = new THREE.DirectionalLight('#fff4e6', 1.55)
  key.position.set(-1.8, 2.6, 6)
  key.castShadow = true
  key.shadow.mapSize.set(4096, 4096)
  const sc = key.shadow.camera
  sc.left = -A * 2.2
  sc.right = A * 2.2
  sc.top = 2.6
  sc.bottom = -2.6
  sc.near = 1
  sc.far = 20
  key.shadow.bias = -0.0002
  key.shadow.normalBias = 0.006
  scene.add(key, key.target)
  scene.add(new THREE.HemisphereLight('#fff8f0', '#2a2420', 0.28))
  // 一盏顶灯（牌桌上那种），台面中间亮四周暗
  const lamp = new THREE.SpotLight('#ffe9cc', 12, 0, 0.75, 0.9, 2)
  lamp.position.set(0, 0.3, 4.2)
  lamp.target.position.set(0, -0.1, 0)
  scene.add(lamp, lamp.target)

  const TS = 16
  const table = new THREE.Mesh(new THREE.PlaneGeometry(TS, TS), K.surfaceMaterial(String(cfg.table || 'felt'), seed % 83, { uvScale: TS }))
  table.receiveShadow = true
  scene.add(table)

  // ── 牌 ──
  const ch = portrait ? 0.62 : seq === 'spread' ? 0.78 : seq === 'grid' || seq === 'pyramid' ? 0.68 : seq === 'circle' || seq === 'carousel' ? 0.72 : n > 7 ? 0.86 : 0.98
  const cw = ch * 0.714
  const th = 0.0075
  const rad = cw * 0.06
  const shape = K.roundRectShape(-cw / 2, -ch / 2, cw / 2, ch / 2, rad)
  const geo = K.splitCaps(new THREE.ExtrudeGeometry(shape, { depth: th, bevelEnabled: false, curveSegments: 6 }), (x, y, gi) => [gi === 1 ? 0.5 - x / cw : x / cw + 0.5, y / ch + 0.5])
  geo.translate(0, 0, -th / 2)
  const TW = n > 9 ? 384 : 512
  const TH = Math.round(TW / 0.714)
  const backTex = K.canvasTex(backCanvas(String(cfg.back || 'red'), TW, TH, seed))
  const backMat = new THREE.MeshPhysicalMaterial({ map: backTex, roughness: 0.38, clearcoat: 0.45, clearcoatRoughness: 0.28, envMapIntensity: 0.6 })
  const edgeMat = new THREE.MeshStandardMaterial({ color: '#f1efe8', roughness: 0.6 })
  const deck = deckOf(n, String(cfg.suits || 'mixed'))
  const cards = deck.map((card, i) => {
    const m = media[i % media.length]
    const faceA = K.canvasTex(faceCanvas(card, TW, TH, seed + i))
    const mc = mediaFace(card, m, TW, TH, seed + i)
    const faceB = K.canvasTex(mc, { mip: !m.video })
    const front = new THREE.MeshPhysicalMaterial({ map: fanLike ? faceA : faceB, roughness: 0.36, clearcoat: 0.45, clearcoatRoughness: 0.28, envMapIntensity: 0.6 })
    const mesh = new THREE.Mesh(geo, [front, backMat, edgeMat])
    mesh.castShadow = true
    mesh.receiveShadow = true
    scene.add(mesh)
    return { i, card, m, mesh, front, faceA, faceB, mc, swapped: !fanLike }
  })

  // ── 姿态 ──
  const Z0 = 0.004
  const hover = 0.42
  const fanY = portrait ? -0.12 : -0.2
  const spread = (Number(cfg.spread) || Math.min(150, 13 * (n - 1) + 10)) * K.DEG
  const reach = ch * 0.42
  const tmp = { p: new THREE.Vector3(), q: new THREE.Quaternion() }
  const eul = new THREE.Euler()
  const set = (p, x, y, z, rx = 0, ry = 0, rz = 0) => {
    p.p.set(x, y, z)
    p.q.setFromEuler(eul.set(rx, ry, rz, 'ZYX'))
    return p
  }
  const lerpPose = (out, a, b, k) => {
    out.p.lerpVectors(a.p, b.p, k)
    out.q.slerpQuaternions(a.q, b.q, k)
    return out
  }
  const mk = () => ({ p: new THREE.Vector3(), q: new THREE.Quaternion() })
  /** 扇形：open 0 = 叠成一叠，1 = 展开；cx / cy 扇子中心底部，spin 整扇再转一点，flipY 整叠绕竖轴翻 */
  function fanPose(out, i, count, open, o = {}) {
    const cx = o.cx ?? 0
    const cy = o.cy ?? fanY
    const sp = o.spread ?? spread
    const k = count > 1 ? i / (count - 1) - 0.5 : 0
    const a = -k * sp * open + (o.spin || 0)
    const r = o.reach ?? reach
    const x = cx - Math.sin(a) * r
    const y = cy + Math.cos(a) * r - reach
    const z = (o.z ?? hover) + i * 0.011 + (o.lift || 0)
    set(out, x, y, z, 0, o.flipY || 0, a)
    if (o.flipY) {
      // 整叠绕扇子的竖轴翻：位置也跟着绕
      const dx = x - cx
      const c = Math.cos(o.flipY)
      out.p.x = cx + dx * c
      out.p.z = z + dx * Math.sin(o.flipY) * -1 + (o.flipZ || 0)
    }
    return out
  }
  /** 一排 / 网格 / 金字塔的位置 */
  function slotOf(i) {
    if (seq === 'grid') {
      const cols = Math.ceil(n / 2)
      const r = Math.floor(i / cols)
      const c = i % cols
      const gx = cw * 1.22
      return [(c - (cols - 1) / 2) * gx, (0.5 - r) * ch * 1.12, Z0]
    }
    if (seq === 'pyramid') {
      const rows = [4, 3, 2, 1]
      let k = i
      let r = 0
      while (r < rows.length - 1 && k >= rows[r]) {
        k -= rows[r]
        r += 1
      }
      const cnt = rows[r]
      return [(k - (cnt - 1) / 2) * cw * 1.12, -0.95 + ch * 0.5 + r * ch * 0.56, Z0 + r * 0.02]
    }
    if (seq === 'spread') {
      const total = Math.min(2 * A * 0.86, cw * n * 0.55)
      return [-total / 2 + cw / 2 + (i / (n - 1)) * (total - cw), -0.05, Z0 + i * 0.0012]
    }
    const gap = Math.min(cw * 1.18, ((2 * A * (portrait ? 0.94 : 0.86)) - cw) / Math.max(1, n - 1))
    return [(i - (n - 1) / 2) * gap, portrait ? 0 : -0.05, Z0 + i * 0.0012]
  }

  const B = plan.beats
  const pickIdx = Math.floor((n - 1) / 2)
  const R = K.rng(seed + 501)
  const jitter = cards.map(() => [(R() - 0.5) * 0.02, (R() - 0.5) * 0.02, (R() - 0.5) * 0.03])

  /** 扇形类（fan / circle / double / riffle / spring / waterfall / orbit / cut）第 i 张在 t 的姿态 */
  function fanSeq(c, t, out) {
    const i = c.i
    const o1 = K.seg(t, B.open1.at, B.open1.end)
    const cl = K.seg(t, B.close.at, B.close.end)
    const fl = K.seg(t, B.flip.at, B.flip.end)
    const o2 = K.seg(t, B.open2.at, B.open2.end)
    const holdK = K.seg(t, B.hold.at, B.hold.end)
    const circle = seq === 'circle'
    const sp2 = circle ? K.TAU * (1 - 1 / n) : seq === 'double' ? Math.min(150 * K.DEG, spread * 1.1) : spread
    // 第二次展开（素材面）：扇面更大、半径更长，每张的素材都露得多一点
    // （合着的时候参数一样，跟着展开的进度慢慢变过去，不会跳）
    const g2 = t >= B.flip.end ? K.easeOut(o2) : 0
    const baseO = circle
      ? { spread: sp2, cy: 0, reach: ch * 0.62 }
      : {
        spread: K.lerp(sp2, Math.min(165 * K.DEG, sp2 * (portrait ? 1.15 : 1.35)), g2),
        reach: K.lerp(reach, reach * (portrait ? 1.2 : n > 7 ? 1.25 : 1.6), g2),
        cy: fanY - (portrait ? 0.04 : n > 7 ? 0.05 : 0.12) * g2
      }
    let open = t < B.close.at ? K.easeOutBack(o1, 1.1) : t < B.open2.at ? 1 - K.easeInOut(cl) : K.easeOutBack(o2, 1.05)
    if (t < B.open1.at) open = 0
    const spin = circle ? (t * 18 + (t > B.open2.at ? 40 * K.easeOut(o2) : 0)) * K.DEG * (open > 0 ? 1 : 0) : Math.sin(t * 1.3) * 0.012 + (t > B.hold.at ? Math.sin(holdK * Math.PI) * 0.02 : 0)
    const flipY = t >= B.flip.at && t < B.open2.at ? K.TAU * K.easeInOut(fl) : 0
    const lift = flipY ? 0.25 * K.bump(fl) : 0
    // 进场：叠着从下面升上来
    const rise = 1 - K.easeOut(K.seg(t, 0, B.open1.at + 0.15))
    const base = { ...baseO, spin, flipY, lift, cy: (baseO.cy ?? fanY) - rise * 0.6 }
    // 第一段的花样
    if (t < B.close.at && seq !== 'fan' && seq !== 'circle') {
      const u = o1
      if (seq === 'double') {
        const left = i < Math.ceil(n / 2)
        const li = left ? i : i - Math.ceil(n / 2)
        const cnt = left ? Math.ceil(n / 2) : n - Math.ceil(n / 2)
        const side = left ? -1 : 1
        fanPose(out, li, cnt, K.easeOutBack(u, 1.1), { spread: spread * 0.8, cx: side * A * (portrait ? 0.32 : 0.45), cy: fanY - rise * 0.6, spin: side * -0.18 * K.easeOut(u) })
        out.p.z += left ? 0 : 0.08
        // 合上时两叠往中间并
        const m = K.easeInOut(cl)
        if (m > 0) {
          const target = fanPose(mk(), i, n, 0, base)
          lerpPose(out, out, target, m)
        }
        return out
      }
      if (seq === 'riffle') {
        // 两半叠一左一右，交错落到中间
        const half = i % 2
        const order = i
        const startK = 0.1 + (order / n) * 0.7
        const k = K.easeInOut(K.seg(u, startK, startK + 0.18))
        const from = set(mk(), (half ? 1 : -1) * cw * 0.75, fanY + reach - 0.05, hover + 0.08 + (n - i) * 0.006, 0, (half ? -1 : 1) * 0.35, (half ? -1 : 1) * 0.12)
        const to = fanPose(mk(), i, n, 0, base)
        lerpPose(out, from, to, k)
        out.p.z += 0.12 * K.bump(k)
        return out
      }
      if (seq === 'spring') {
        const startK = (i / n) * 0.75
        const k = K.seg(u, startK, startK + 0.25)
        const from = set(mk(), -A * 0.62, fanY + reach * 0.4, hover + (n - i) * 0.008, 0, 0, 0.3)
        const to = fanPose(mk(), i, n, 1, base)
        lerpPose(out, from, to, K.easeOut(k))
        out.p.z += 0.7 * K.bump(k)
        out.p.y += 0.35 * K.bump(k)
        return out
      }
      if (seq === 'waterfall') {
        const startK = (i / n) * 0.6
        const k = K.seg(u, startK, startK + 0.32)
        const from = set(mk(), (jitter[i][0] - 0.01) * 20, 1.9, hover + 0.4, 0.6, 0.4, (i % 2 ? 1 : -1) * 0.8)
        const stack = fanPose(mk(), i, n, 0, base)
        lerpPose(out, from, stack, K.easeOut(k))
        out.p.x += Math.sin(k * 9 + i) * 0.08 * (1 - k)
        if (u > 0.85) lerpPose(out, out, fanPose(mk(), i, n, 1, base), K.easeOutBack(K.seg(u, 0.85, 1), 1.1))
        return out
      }
      if (seq === 'orbit') {
        // 一圈牌在画面里绕着转，越转越近，收成一扇
        const ang = (i / n) * K.TAU + t * 2.2
        const rr = K.lerp(portrait ? 0.7 : 1.15, 0.2, K.easeInOut(u))
        const from = set(mk(), Math.cos(ang) * rr * (portrait ? 1 : 1.4), Math.sin(ang) * rr * 0.75, hover + 0.3 + Math.sin(ang) * 0.2, 0, Math.cos(ang) * 0.5, ang + Math.PI / 2)
        const to = fanPose(mk(), i, n, 1, base)
        lerpPose(out, from, to, K.easeInOut(K.seg(u, 0.55, 1)))
        return out
      }
      if (seq === 'cut') {
        // 上半叠滑出去 → 压到下面 → 滑回来；最后扇开一下
        const top = i >= Math.floor(n / 2)
        const stack = fanPose(mk(), i, n, 0, base)
        if (top) {
          const s1 = K.easeInOut(K.seg(u, 0.05, 0.35))
          const s2 = K.easeInOut(K.seg(u, 0.35, 0.65))
          out.p.copy(stack.p)
          out.q.copy(stack.q)
          out.p.x += cw * 1.1 * s1 * (1 - s2)
          out.p.y += 0.06 * s1 * (1 - s2)
          out.p.z += 0.08 * s1 - (0.08 + n * 0.011 * 0.5) * s2
        } else {
          out.p.copy(stack.p)
          out.q.copy(stack.q)
          out.p.z += n * 0.011 * 0.5 * K.easeInOut(K.seg(u, 0.35, 0.65))
        }
        const open = K.easeOutBack(K.seg(u, 0.72, 1), 1.1)
        if (open > 0) lerpPose(out, out, fanPose(mk(), i, n, 1, base), open)
        return out
      }
    }
    fanPose(out, i, n, Math.max(0, open), base)
    return out
  }

  /** 发牌类：背面朝上摆好 → 翻开（就是素材） */
  function dealSeq(c, t, out) {
    const i = c.i
    const d = K.seg(t, B.deal.at, B.deal.end)
    const r = K.seg(t, B.reveal.at, B.reveal.end)
    const [sx, sy, sz] = slotOf(i)
    const face = set(mk(), sx + jitter[i][0], sy + jitter[i][1], sz, 0, 0, jitter[i][2])
    const down = set(mk(), sx + jitter[i][0], sy + jitter[i][1], sz, 0, Math.PI, jitter[i][2])
    if (seq === 'carousel') {
      // 竖着围成一圈（绕 y 轴慢慢转），一开始背面朝外，翻开那段一张张转身亮出素材
      const spinUp = K.easeOut(K.seg(t, 0, B.deal.end))
      const ang = (i / n) * K.TAU + t * 0.7 + (1 - spinUp) * 1.2
      const rr = portrait ? 0.62 : 0.92
      const x = Math.sin(ang) * rr
      const z = 0.7 + Math.cos(ang) * rr
      const st = B.reveal.at + (i / n) * (B.reveal.end - B.reveal.at) * 0.75
      const fk = K.easeInOut(K.seg(t, st, st + 0.45))
      set(out, x, 0.02 + 0.03 * Math.sin(t * 1.4 + i), z, 0, ang + Math.PI * (1 - fk), 0)
      return out
    }
    if (seq === 'throw') {
      const startK = (i / n) * 0.8
      const k = K.seg(d, startK, startK + 0.22)
      const side = i % 2 ? 1 : -1
      const from = set(mk(), side * (A + 0.9), sy + (R() * 0 + 0.6), 1.2, 0.4, side * 0.6, side * 9)
      if (k <= 0) {
        out.p.copy(from.p)
        out.q.copy(from.q)
        c.mesh.visible = false
        return out
      }
      c.mesh.visible = true
      const e = K.easeOut5(k)
      out.p.lerpVectors(from.p, face.p, e)
      out.p.z += 0.5 * K.bump(e)
      eul.set(0.4 * (1 - e), side * 0.6 * (1 - e), jitter[i][2] + side * 9 * (1 - e), 'ZYX')
      out.q.setFromEuler(eul)
      return out
    }
    // 发牌的起点：牌堆
    const deckPos = seq === 'flush' ? set(mk(), 0, -1.6, Z0 + 0.1) : seq === 'rise' ? set(mk(), 0, portrait ? -0.75 : -0.55, Z0 + (n - i) * 0.006, 0, Math.PI, 0) : set(mk(), A * 0.78, 0.82, Z0 + (n - i) * 0.006, 0, Math.PI, 0.25)
    if (seq === 'rise') {
      // 牌堆先滑进来，翻开时一张张升起来转身、排到一排里
      const enter = K.easeOut(K.seg(t, B.deal.at, B.deal.at + 0.8))
      const stack = set(mk(), 0, deckPos.p.y - 1.5 * (1 - enter), deckPos.p.z, 0, Math.PI, 0)
      const st = B.reveal.at + (i / n) * (B.reveal.end - B.reveal.at) * 0.7
      const k = K.seg(t, st, st + 0.6)
      if (k <= 0) {
        out.p.copy(stack.p)
        out.q.copy(stack.q)
        return out
      }
      const e = K.easeInOut(k)
      lerpPose(out, stack, face, e)
      out.p.z += 0.6 * K.bump(e)
      out.p.y += 0.25 * K.bump(e)
      return out
    }
    // 一张张发出去（背面朝上滑到位）
    const dealStart = (i / n) * 0.75
    const dk = K.easeOut5(K.seg(d, dealStart, dealStart + 0.28))
    if (seq === 'spread') {
      // 魔术师摊牌：整叠在左边，一路抹开
      const left = set(mk(), slotOf(0)[0], -0.05, Z0 + 0.03, 0, Math.PI, 0)
      const k = K.easeInOut(K.seg(d, 0.1, 0.85))
      const along = K.clamp(k * n - i * 0.15, 0, 1) >= 0 ? K.easeOut(K.clamp((k - i / (n * 1.2)) * 2.2, 0, 1)) : 0
      lerpPose(out, left, down, along)
    } else lerpPose(out, deckPos, down, dk)
    if (seq !== 'spread') out.p.z += 0.12 * K.bump(dk)
    // 翻开
    let flipAt
    if (seq === 'grid') {
      const cols = Math.ceil(n / 2)
      flipAt = ((i % cols) + Math.floor(i / cols)) / (cols + 1)
    } else if (seq === 'pyramid') flipAt = (i / n) * 0.85
    else if (seq === 'spread') flipAt = (i / n) * 0.7
    else flipAt = (i / n) * 0.75
    const fk = K.easeInOut(K.seg(r, flipAt, flipAt + (seq === 'spread' ? 0.22 : 0.3)))
    if (fk > 0) {
      const p = out.p.clone()
      lerpPose(out, { p, q: down.q }, { p, q: face.q }, fk)
      out.p.z += (seq === 'spread' ? 0.05 : 0.22) * K.bump(fk)
      if (seq === 'spread') out.p.x += cw * 0.18 * K.bump(fk)
    }
    return out
  }

  // ── 镜头 / 交接 ──
  const hH = 2 * Math.tan((fov * Math.PI) / 360)
  const pickMedia = cards[pickIdx].m
  const hand = K.fullscreenPlane(hH * A, hH, K.mediaTex(pickMedia, A))
  hand.position.set(0, 0, -1)
  hand.material.depthTest = false
  camera.add(hand)
  const fin = B.finale
  const tilted = !fanLike && seq !== 'carousel' && seq !== 'throw'
  function camPose(t) {
    const k = K.easeOut(K.seg(t, 0, plan.total))
    const dist = D * K.lerp(1.12, 1.0, k)
    const pitch = (tilted ? K.lerp(-22, -14, k) : seq === 'carousel' ? -12 : K.lerp(-6, -3, k)) * K.DEG
    const yaw = (K.noise1(t * 0.4, seed) * 1.2 + (tilted ? K.lerp(-6, 2, k) : 0)) * K.DEG
    camera.position.set(dist * Math.sin(yaw) * Math.cos(pitch), dist * Math.sin(pitch) + (fanLike ? -0.05 : 0), dist * Math.cos(yaw) * Math.cos(pitch))
    camera.up.set(0, 1, 0)
    camera.lookAt(0, fanLike ? -0.05 : seq === 'carousel' ? -0.05 : 0, seq === 'carousel' ? 0.6 : 0)
    camera.updateMatrixWorld()
  }

  const out = mk()
  const camPos = new THREE.Vector3()
  const camQ = new THREE.Quaternion()
  function update(t) {
    camPose(t)
    for (const c of cards) {
      c.mesh.visible = true
      if (fanLike) fanSeq(c, t, out)
      else dealSeq(c, t, out)
      // 扇形类：整叠翻到背面朝镜头那一刻换成素材牌面
      if (fanLike) {
        const want = t >= (B.flip.at + B.flip.end) / 2
        if (want !== c.swapped) {
          c.front.map = want ? c.faceB : c.faceA
          c.front.needsUpdate = true
          c.swapped = want
        }
      }
      // 结尾：抽一张飞向镜头（素材铺满）
      if ((finale === 'pick' || finale === 'fill') && c.i === pickIdx && t > fin.at) {
        const k = K.seg(t, fin.at, fin.end)
        const up = K.easeOut(K.seg(k, 0, 0.3))
        const fly = K.easeInOut(K.seg(k, 0.22, 1))
        out.p.y += 0.3 * up * (1 - fly)
        out.p.z += 0.15 * up * (1 - fly)
        // 镜头前：牌面中间那块素材正好盖满画面的位置
        camera.getWorldPosition(camPos)
        camera.getWorldQuaternion(camQ)
        const mediaH = ch * (MEDIA_RECT.y1 - MEDIA_RECT.y0)
        const mediaW = cw * (MEDIA_RECT.x1 - MEDIA_RECT.x0)
        const dist = Math.min(mediaH, mediaW / A) / 2 / Math.tan((fov * Math.PI) / 360)
        const target = new THREE.Vector3(0, 0, -dist).applyQuaternion(camQ).add(camPos)
        out.p.lerp(target, fly)
        out.q.slerp(camQ, fly)
      }
      c.mesh.position.copy(out.p)
      c.mesh.quaternion.copy(out.q)
      // 视频素材：亮着素材面的牌每帧重画
      if (c.m.video && c.swapped && c.m.video.readyState >= 2) {
        mediaFace(c.card, c.m, TW, TH, seed + c.i, c.mc)
        c.faceB.needsUpdate = true
      }
    }
    let handK = 0
    if (finale === 'pick' || finale === 'fill') handK = K.easeInOut(K.seg(t, fin.at + (fin.end - fin.at) * 0.62, fin.end))
    hand.material.opacity = handK
    hand.visible = handK > 0.001
    const end = finale === 'pick' || finale === 'fill' ? K.seg(t, fin.at + (fin.end - fin.at) * 0.5, fin.end) : 0
    return { vignette: 0.5 * (1 - end), grain: 0.02 * (1 - end) }
  }
  return { scene, camera, update }
}
