/**
 * intro3d-porcelain-items.js —— 瓷器与金属展台（intro3d-porcelain.js）台上的东西和贴图：
 * - 瓷器：旋转体瓶子（梅瓶 / 玉壶春 / 胆瓶 / 柳叶瓶 / 观音瓶 / 棒槌瓶 / 凤尾尊 / 赏瓶 / 花觚）+ 程序画的纹饰（青花缠枝莲、莲瓣、如意云头、回纹、蕉叶、粉彩牡丹、描金…）；
 * - 金属：金银元宝（参数曲面，元宝顶上刻「金 / 银」、正面刻符号）、金属锭（倒角挤出体，正面刻字；铅锭刻「有毒」+ 骷髅警示）；
 * - 人：抠好的全身像立牌（透明通道参与投影）；碎瓷片、烟团、金光、摄影棚反射环境；圆台台面、屏风、元素牌、标签的贴图。
 *
 * 道具（prop）接口：{ kind, group（原点在底面中心）, h 高, w 半宽, spin 能不能自己转, mats 材质, setLevel(亮度 0..1), setClip(裁切平面 | null) }。
 * 全部确定性（同一个 seed 画出来一样），不碰 Math.random / Date。
 */
import * as THREE from 'three'
import * as K from './intro3d-kit.js'

const TAU = Math.PI * 2

// ── 噪声（小画布，按需放大用）────────────────────────────────────────

function vnoise2(seed) {
  return (x, y, px, py) => {
    const xi = Math.floor(x)
    const yi = Math.floor(y)
    const xf = x - xi
    const yf = y - yi
    const mx = (v) => ((v % px) + px) % px
    const my = (v) => ((v % py) + py) % py
    const a = K.hash(mx(xi), my(yi), seed)
    const b = K.hash(mx(xi + 1), my(yi), seed)
    const c = K.hash(mx(xi), my(yi + 1), seed)
    const d = K.hash(mx(xi + 1), my(yi + 1), seed)
    const u = xf * xf * (3 - 2 * xf)
    const v = yf * yf * (3 - 2 * yf)
    return K.lerp(K.lerp(a, b, u), K.lerp(c, d, u), v)
  }
}
/** w×h 的平铺分形噪声画布：fn(值 0..1, u, v, out[r,g,b,a]) */
function noiseCanvas(w, h, cx, cy, oct, seed, fn) {
  const c = K.mkCanvas(w, h)
  const g = c.getContext('2d')
  const im = g.createImageData(w, h)
  const n = vnoise2(seed)
  const out = [0, 0, 0, 255]
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      let s = 0
      let a = 1
      let norm = 0
      let f = 1
      for (let o = 0; o < oct; o += 1) {
        s += a * n((x / w) * cx * f, (y / h) * cy * f, cx * f, cy * f)
        norm += a
        a *= 0.5
        f *= 2
      }
      fn(s / norm, x / w, y / h, out)
      const k = (y * w + x) * 4
      im.data[k] = out[0]
      im.data[k + 1] = out[1]
      im.data[k + 2] = out[2]
      im.data[k + 3] = out[3]
    }
  }
  g.putImageData(im, 0, 0)
  return c
}
const rgb = (hex) => {
  const c = new THREE.Color(hex)
  return [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)]
}
const rgba = (hex, a) => {
  const [r, g, b] = rgb(hex)
  return `rgba(${r},${g},${b},${a})`
}

// ── 瓶型（旋转体轮廓：[半径, 高]，都按瓶高 1 归一）────────────────────

const SHAPES = {
  meiping: { H: 1.42, p: [[0.105, 0], [0.11, 0.03], [0.122, 0.1], [0.152, 0.25], [0.19, 0.45], [0.222, 0.62], [0.232, 0.72], [0.212, 0.8], [0.158, 0.865], [0.086, 0.895], [0.058, 0.915], [0.056, 0.95], [0.071, 0.965], [0.073, 0.985], [0.064, 1]] },
  yuhuchun: { H: 1.36, p: [[0.12, 0], [0.128, 0.03], [0.19, 0.11], [0.228, 0.21], [0.222, 0.32], [0.17, 0.44], [0.104, 0.57], [0.072, 0.67], [0.066, 0.76], [0.08, 0.86], [0.112, 0.95], [0.134, 1]] },
  danping: { H: 1.4, p: [[0.12, 0], [0.13, 0.03], [0.196, 0.1], [0.232, 0.2], [0.232, 0.3], [0.196, 0.4], [0.122, 0.5], [0.072, 0.58], [0.06, 0.7], [0.06, 0.85], [0.064, 0.96], [0.07, 1]] },
  liuye: { H: 1.5, p: [[0.058, 0], [0.064, 0.02], [0.07, 0.08], [0.098, 0.3], [0.13, 0.55], [0.136, 0.66], [0.118, 0.78], [0.078, 0.88], [0.05, 0.93], [0.045, 0.96], [0.054, 0.98], [0.057, 1]] },
  guanyin: { H: 1.44, p: [[0.11, 0], [0.104, 0.03], [0.1, 0.06], [0.12, 0.15], [0.158, 0.35], [0.196, 0.6], [0.2, 0.7], [0.176, 0.78], [0.11, 0.83], [0.08, 0.86], [0.075, 0.9], [0.09, 0.95], [0.118, 0.99], [0.124, 1]] },
  bangchui: { H: 1.42, p: [[0.148, 0], [0.153, 0.02], [0.158, 0.05], [0.163, 0.4], [0.168, 0.6], [0.163, 0.64], [0.12, 0.68], [0.075, 0.71], [0.065, 0.75], [0.065, 0.88], [0.07, 0.92], [0.108, 0.95], [0.128, 0.97], [0.128, 1]], ridges: [] },
  fengwei: { H: 1.38, p: [[0.15, 0], [0.145, 0.03], [0.13, 0.08], [0.11, 0.18], [0.12, 0.28], [0.168, 0.4], [0.178, 0.48], [0.15, 0.56], [0.1, 0.62], [0.09, 0.7], [0.11, 0.8], [0.15, 0.9], [0.198, 0.98], [0.203, 1]], ridges: [0.29, 0.58, 0.64] },
  shangping: { H: 1.4, p: [[0.12, 0], [0.125, 0.03], [0.178, 0.1], [0.222, 0.2], [0.232, 0.3], [0.212, 0.4], [0.15, 0.48], [0.086, 0.53], [0.07, 0.58], [0.064, 0.75], [0.06, 0.9], [0.064, 0.96], [0.074, 1]] },
  gu: { H: 1.36, p: [[0.13, 0], [0.125, 0.03], [0.11, 0.1], [0.1, 0.25], [0.114, 0.33], [0.134, 0.4], [0.134, 0.46], [0.11, 0.52], [0.086, 0.58], [0.09, 0.68], [0.12, 0.8], [0.168, 0.92], [0.198, 1]], ridges: [0.4, 0.46] }
}
const VASE_SHAPE = { qinghua: 'meiping', fencai: 'yuhuchun', jihong: 'danping', longquan: 'fengwei', huangyou: 'bangchui', wujin: 'liuye', dehua: 'guanyin', falang: 'shangping', jun: 'gu' }
/** 外壁 v 只用到 VS，最上面一条（VS..1）留给瓶口里面的釉色 */
const VS = 0.985

/** 瓶子：旋转体（外壁 + 口沿 + 一段内壁），UV 的 v = 高度（纹饰按高度分带），正面（+z）在 u = 0.5 */
function vaseGeometry(shapeKey) {
  const S = SHAPES[shapeKey] || SHAPES.meiping
  const curve = new THREE.SplineCurve(S.p.map(([r, y]) => new THREE.Vector2(r, y)))
  const outer = curve.getSpacedPoints(150)
  for (const pt of outer) for (const yr of S.ridges || []) pt.x += 0.006 * Math.exp(-(((pt.y - yr) / 0.007) ** 2))
  const th = 0.012
  const rf = S.p[0][0]
  const pts = [new THREE.Vector2(0, 0.006), new THREE.Vector2(rf * 0.84, 0.006), new THREE.Vector2(rf * 0.9, 0)]
  const vs = [0.0, 0.0, 0.0]
  for (const pt of outer) {
    pts.push(pt.clone())
    vs.push(Math.min(VS, pt.y * VS))
  }
  const rim = outer[outer.length - 1]
  pts.push(new THREE.Vector2(rim.x - th * 0.35, 1 + th * 0.35), new THREE.Vector2(rim.x - th, 1))
  vs.push(0.995, 0.995)
  // 内壁：沿着外壁往下一段（口里看得到的那一截）
  for (let i = outer.length - 2; i >= 0 && outer[i].y > 0.84; i -= 1) {
    pts.push(new THREE.Vector2(Math.max(0.004, outer[i].x - th), outer[i].y))
    vs.push(0.995)
  }
  pts.push(new THREE.Vector2(0.002, 0.84))
  vs.push(0.995)
  const geo = new THREE.LatheGeometry(pts, 144, Math.PI, TAU)
  const uv = geo.attributes.uv
  const np = pts.length
  for (let i = 0; i < uv.count; i += 1) uv.setY(i, vs[i % np])
  uv.needsUpdate = true
  geo.scale(S.H, S.H, S.H)
  const maxR = Math.max(...S.p.map((p) => p[0])) * S.H
  return { geo, H: S.H, maxR, np, segs: 144 }
}

// ── 纹饰画笔（画布 2048×2048：横 = 绕瓶一圈，竖 = 高度，下面是瓶底）──────────

const TW = 2048
const TH = 2048
const Y = (yn) => (1 - yn * VS) * TH
const band = (y0, y1) => ({ top: Y(y1), bot: Y(y0), h: Y(y0) - Y(y1) })

function hline(g, yn, w, col) {
  g.fillStyle = col
  g.fillRect(0, Y(yn) - w / 2, TW, w)
}
function hfill(g, y0, y1, col) {
  g.fillStyle = col
  g.fillRect(0, Y(y1), TW, Y(y0) - Y(y1))
}
/** 回纹 */
function meander(g, y0, y1, n, col) {
  const { top, h } = band(y0, y1)
  const uw = TW / n
  const P = [[0, 1], [0, 0], [1, 0], [1, 0.8], [0.22, 0.8], [0.22, 0.22], [0.78, 0.22], [0.78, 0.58], [0.44, 0.58], [0.44, 0.4]]
  g.strokeStyle = col
  g.lineWidth = Math.max(2, h * 0.09)
  g.lineJoin = 'miter'
  g.lineCap = 'square'
  for (let i = 0; i < n; i += 1) {
    const x0 = i * uw + uw * 0.08
    const w = uw * 0.84
    g.beginPath()
    P.forEach(([px, py], j) => {
      const X = x0 + px * w
      const YY = top + h * 0.12 + py * h * 0.76
      if (j) g.lineTo(X, YY)
      else g.moveTo(X, YY)
    })
    g.stroke()
  }
}
function petalPath(g, cx, yb, yt, w) {
  const d = yb - yt
  g.moveTo(cx - w / 2, yb)
  g.bezierCurveTo(cx - w / 2, yb - d * 0.62, cx - w * 0.2, yt + d * 0.08, cx, yt)
  g.bezierCurveTo(cx + w * 0.2, yt + d * 0.08, cx + w / 2, yb - d * 0.62, cx + w / 2, yb)
}
/** 莲瓣（up：瓣尖朝上；down：倒挂） */
function petals(g, y0, y1, n, col, wash, down = false, lw = 5) {
  const { top, bot, h } = band(y0, y1)
  const uw = TW / n
  g.lineWidth = lw
  g.strokeStyle = col
  for (let i = 0; i < n; i += 1) {
    const cx = (i + 0.5) * uw
    const yb = down ? top : bot
    const yt = down ? bot - h * 0.04 : top + h * 0.04
    g.beginPath()
    petalPath(g, cx, yb, yt, uw * 0.94)
    if (wash) {
      g.fillStyle = wash
      g.fill()
    }
    g.stroke()
    g.beginPath()
    petalPath(g, cx, yb, yb + (yt - yb) * 0.7, uw * 0.58)
    g.lineWidth = lw * 0.7
    g.stroke()
    g.lineWidth = lw
    g.beginPath()
    g.arc(cx, yb + (yt - yb) * 0.32, uw * 0.07, 0, TAU)
    g.fillStyle = col
    g.fill()
  }
}
/** 如意云头（从上面那条线倒挂下来，下端三瓣如意头） */
function ruyi(g, y0, y1, n, col, wash, lw = 5) {
  const { top, bot, h } = band(y0, y1)
  const uw = TW / n
  g.lineWidth = lw
  g.strokeStyle = col
  for (let i = 0; i < n; i += 1) {
    const cx = (i + 0.5) * uw
    const w = uw * 0.86
    const r = w * 0.17
    const tip = bot - h * 0.04
    g.beginPath()
    g.moveTo(cx - w / 2, top)
    g.bezierCurveTo(cx - w * 0.5, top + h * 0.45, cx - w * 0.36, tip - r * 2.2, cx - r * 1.1, tip - r * 1.4)
    g.arc(cx - r * 1.05, tip - r * 1.15, r, -Math.PI * 0.35, Math.PI * 0.75, true)
    g.quadraticCurveTo(cx - r * 0.5, tip - r * 0.1, cx, tip)
    g.quadraticCurveTo(cx + r * 0.5, tip - r * 0.1, cx + r * 0.2, tip - r * 0.6)
    g.arc(cx + r * 1.05, tip - r * 1.15, r, Math.PI * 0.25, Math.PI * 1.35, true)
    g.bezierCurveTo(cx + w * 0.36, tip - r * 2.2, cx + w * 0.5, top + h * 0.45, cx + w / 2, top)
    g.closePath()
    if (wash) {
      g.fillStyle = wash
      g.fill()
    }
    g.stroke()
    // 里面一朵小花
    const fy = top + h * 0.42
    g.beginPath()
    for (let k = 0; k < 5; k += 1) {
      const a = (k / 5) * TAU - Math.PI / 2
      g.moveTo(cx, fy)
      g.ellipse(cx + Math.cos(a) * r * 0.55, fy + Math.sin(a) * r * 0.55, r * 0.42, r * 0.24, a, 0, TAU)
    }
    g.fillStyle = col
    g.fill()
  }
}
/** 蕉叶（瓣尖朝上，中脉 + 侧脉） */
function leaves(g, y0, y1, n, col, wash, lw = 4) {
  const { top, bot, h } = band(y0, y1)
  const uw = TW / n
  g.lineWidth = lw
  g.strokeStyle = col
  for (let i = 0; i < n; i += 1) {
    const cx = (i + 0.5) * uw
    g.beginPath()
    g.moveTo(cx - uw * 0.44, bot)
    g.quadraticCurveTo(cx - uw * 0.42, top + h * 0.32, cx, top + h * 0.02)
    g.quadraticCurveTo(cx + uw * 0.42, top + h * 0.32, cx + uw * 0.44, bot)
    g.closePath()
    if (wash) {
      g.fillStyle = wash
      g.fill()
    }
    g.stroke()
    g.beginPath()
    g.moveTo(cx, bot)
    g.lineTo(cx, top + h * 0.1)
    for (let j = 1; j < 7; j += 1) {
      const yy = bot - h * (j / 7.5) * 0.86
      const ww = uw * 0.3 * (1 - j / 8)
      g.moveTo(cx, yy)
      g.lineTo(cx - ww, yy + h * 0.05)
      g.moveTo(cx, yy)
      g.lineTo(cx + ww, yy + h * 0.05)
    }
    g.lineWidth = lw * 0.6
    g.stroke()
    g.lineWidth = lw
  }
}
/** 海水（底足那圈，一排排鳞状弧） */
function waves(g, y0, y1, n, col, lw = 3) {
  const { top, h } = band(y0, y1)
  const uw = TW / n
  g.strokeStyle = col
  g.lineWidth = lw
  for (let row = 0; row < 3; row += 1) {
    const yy = top + h * (0.3 + row * 0.3)
    for (let i = -1; i <= n; i += 1) {
      const cx = (i + (row % 2) * 0.5 + 0.5) * uw
      for (let k = 0; k < 3; k += 1) {
        g.beginPath()
        g.arc(cx, yy, uw * (0.48 - k * 0.14), Math.PI * 1.05, Math.PI * 1.95)
        g.stroke()
      }
    }
  }
}
function petalAt(g, x, y, len, wid, ang) {
  g.save()
  g.translate(x, y)
  g.rotate(ang)
  g.beginPath()
  g.moveTo(0, 0)
  g.bezierCurveTo(-wid, -len * 0.3, -wid * 0.7, -len * 0.9, 0, -len)
  g.bezierCurveTo(wid * 0.7, -len * 0.9, wid, -len * 0.3, 0, 0)
  g.restore()
}
/** 正面的莲花（三层花瓣扇开 + 莲蓬） */
function lotus(g, x, y, s, col, wash, lw) {
  const base = y + s * 0.42
  const layers = [
    [7, 1.0, 0.3, 1.35],
    [5, 0.78, 0.26, 1.0],
    [3, 0.56, 0.22, 0.6]
  ]
  g.lineWidth = lw
  g.strokeStyle = col
  for (const [n, len, wid, spread] of layers) {
    for (let i = 0; i < n; i += 1) {
      const a = n === 1 ? 0 : -spread + (2 * spread * i) / (n - 1)
      g.beginPath()
      petalAt(g, x, base, s * len, s * wid, a)
      g.fillStyle = wash
      g.fill()
      g.stroke()
    }
  }
  g.beginPath()
  g.ellipse(x, base - s * 0.34, s * 0.16, s * 0.1, 0, 0, TAU)
  g.fillStyle = col
  g.fill()
}
/** 牡丹（层层荷叶边的圆花，中间深） */
function peony(g, x, y, s, c1, c2, edge) {
  for (let L = 0; L < 4; L += 1) {
    const r = s * (1 - L * 0.21)
    g.beginPath()
    for (let k = 0; k <= 72; k += 1) {
      const a = (k / 72) * TAU
      const rr = r * (1 + 0.1 * Math.sin(a * 9 + L * 1.3) + 0.05 * Math.sin(a * 17 + L))
      const px = x + Math.cos(a) * rr
      const py = y + Math.sin(a) * rr * 0.86
      if (k) g.lineTo(px, py)
      else g.moveTo(px, py)
    }
    const gr = g.createRadialGradient(x, y, 0, x, y, r)
    gr.addColorStop(0, c1)
    gr.addColorStop(1, c2)
    g.fillStyle = gr
    g.fill()
    g.lineWidth = 2
    g.strokeStyle = edge
    g.stroke()
  }
  g.fillStyle = 'rgba(232,190,60,0.9)'
  for (let k = 0; k < 9; k += 1) {
    const a = (k / 9) * TAU
    g.beginPath()
    g.arc(x + Math.cos(a) * s * 0.12, y + Math.sin(a) * s * 0.1, s * 0.035, 0, TAU)
    g.fill()
  }
}
function leafAt(g, x, y, len, wid, ang, fill, vein) {
  g.save()
  g.translate(x, y)
  g.rotate(ang)
  g.beginPath()
  g.moveTo(0, 0)
  g.quadraticCurveTo(len * 0.45, -wid, len, 0)
  g.quadraticCurveTo(len * 0.45, wid, 0, 0)
  g.fillStyle = fill
  g.fill()
  g.beginPath()
  g.moveTo(0, 0)
  g.lineTo(len * 0.92, 0)
  g.lineWidth = 2
  g.strokeStyle = vein
  g.stroke()
  g.restore()
}
/** 缠枝：一条正弦主茎绕瓶一圈，每个弯里一朵花（flower：lotus / peony / none），茎上长叶子和卷须 */
function scroll(g, y0, y1, n, col, wash, flower, o = {}) {
  const { top, bot, h } = band(y0, y1)
  const yc = (top + bot) / 2
  const a = h * 0.2
  const P = TW / n
  const lw = o.lw || Math.max(3, h * 0.02)
  const yAt = (x) => yc + a * Math.sin((x / P) * TAU)
  g.strokeStyle = col
  g.lineCap = 'round'
  g.lineWidth = lw
  g.beginPath()
  for (let x = -8; x <= TW + 8; x += 6) {
    if (x <= -8) g.moveTo(x, yAt(x))
    else g.lineTo(x, yAt(x))
  }
  g.stroke()
  const s = Math.min(P * 0.27, h * 0.28)
  for (let k = 0; k < n; k += 1) {
    for (const [xf, side] of [
      [(k + 0.25) * P, -1],
      [(k + 0.75) * P, 1]
    ]) {
      const fx = xf
      const fy = yc + side * a * 0.12
      // 卷须：从茎上起，绕一圈卷到花
      const sx = xf - P * 0.2
      g.beginPath()
      g.moveTo(sx, yAt(sx))
      g.bezierCurveTo(sx + P * 0.02, fy - side * s * 1.0, fx - s * 1.2, fy - side * s * 0.2, fx - s * 0.55, fy + side * s * 0.15)
      g.lineWidth = lw * 0.7
      g.stroke()
      // 叶子
      for (let j = 0; j < 3; j += 1) {
        const lx = xf + P * (0.1 + j * 0.09)
        const ly = yAt(lx)
        leafAt(g, lx, ly, s * 0.55, s * 0.17, side * (0.8 + j * 0.3) - Math.PI / 2 + (j % 2 ? 0.4 : -0.2), o.leaf || wash, col)
      }
      // 小卷须
      g.beginPath()
      const cx2 = xf + P * 0.32
      const cy2 = yAt(cx2) - side * s * 0.5
      g.arc(cx2, cy2, s * 0.16, 0, Math.PI * 1.6)
      g.lineWidth = lw * 0.55
      g.stroke()
      g.lineWidth = lw
      if (flower === 'lotus') lotus(g, fx, fy, s, col, wash, lw * 0.7)
      else if (flower === 'peony') peony(g, fx, fy, s * 0.62, o.c1 || '#c2305a', o.c2 || '#f7c9d6', o.edge || 'rgba(140,30,60,0.6)')
    }
  }
}

/** 一层「青花发色」：先在 layer 上画纹饰，再用噪声改透明度（钴料堆积处深、薄处浅），点几处铁锈斑，最后叠到底上 */
function cobaltLayer(g, seed, draw) {
  const L = K.mkCanvas(TW, TH)
  const lg = K.ctx2d(L)
  draw(lg)
  const nz = noiseCanvas(256, 256, 8, 8, 3, seed + 31, (v, u, w, o) => {
    o[0] = 0
    o[1] = 0
    o[2] = 0
    o[3] = 255 * K.clamp(0.5 + v * 0.75, 0, 1)
  })
  lg.globalCompositeOperation = 'destination-in'
  lg.drawImage(nz, 0, 0, TW, TH)
  lg.globalCompositeOperation = 'source-atop'
  const r = K.rng(seed + 77)
  lg.fillStyle = 'rgba(12,22,60,0.55)'
  for (let i = 0; i < 1400; i += 1) {
    lg.beginPath()
    lg.arc(r() * TW, r() * TH, 1.5 + r() * 4.5, 0, TAU)
    lg.fill()
  }
  lg.globalCompositeOperation = 'source-over'
  g.save()
  g.filter = 'blur(1.4px)'
  g.drawImage(L, 0, 0)
  g.restore()
}
/** 釉面的一点不匀（整张轻轻叠一层噪声） */
function glazeNoise(g, seed, dark, light, alpha) {
  const nz = noiseCanvas(256, 256, 6, 6, 4, seed + 5, (v, u, w, o) => {
    const c = v > 0.5 ? light : dark
    o[0] = c[0]
    o[1] = c[1]
    o[2] = c[2]
    o[3] = 255 * alpha * Math.abs(v - 0.5) * 2
  })
  g.drawImage(nz, 0, 0, TW, TH)
}
/** 底足一圈露胎（没上釉的瓷胎） */
function footRing(g) {
  hfill(g, 0, 0.012, '#dccbaa')
}
/** 竖着往下淌的窑变（钧窑的蓝斑、霁红口沿的白） */
function streaks(g, seed, col, alpha, cells = 26) {
  const nz = noiseCanvas(256, 256, cells, 3, 3, seed + 9, (v, u, w, o) => {
    const c = rgb(col)
    o[0] = c[0]
    o[1] = c[1]
    o[2] = c[2]
    o[3] = 255 * alpha * K.smooth(K.clamp((v - 0.48) * 4, 0, 1))
  })
  g.drawImage(nz, 0, 0, TW, TH)
}
/** 竖直渐变底色（下 → 上） */
function vgrad(g, stops) {
  const gr = g.createLinearGradient(0, TH, 0, 0)
  for (const [k, c] of stops) gr.addColorStop(k, c)
  g.fillStyle = gr
  g.fillRect(0, 0, TW, TH)
}

/** 每件瓷器的纹饰：返回 { col, gold?（描金遮罩画布）, rough, clear, env } */
function paintVase(id, seed) {
  const col = K.mkCanvas(TW, TH)
  const g = K.ctx2d(col)
  let gold = null
  const goldLayer = () => {
    if (!gold) gold = K.mkCanvas(TW, TH)
    return K.ctx2d(gold)
  }
  /** 金色的笔：颜色画布和描金遮罩各画一遍 */
  const both = (fn, colr) => {
    fn(g, colr)
    fn(goldLayer(), '#ffffff')
  }
  let rough = 0.3
  let clear = 1
  let env = 0.95
  const CO = '#1b3a8f'
  const COW = 'rgba(46,86,176,0.55)'
  if (id === 'qinghua') {
    g.fillStyle = '#f2f4f6'
    g.fillRect(0, 0, TW, TH)
    glazeNoise(g, seed, [214, 222, 232], [252, 252, 250], 0.35)
    cobaltLayer(g, seed, (lg) => {
      hline(lg, 0.02, 6, CO)
      hline(lg, 0.028, 3, CO)
      petals(lg, 0.034, 0.17, 14, CO, COW, false, 5)
      hline(lg, 0.176, 4, CO)
      hline(lg, 0.186, 3, CO)
      scroll(lg, 0.2, 0.635, 4, CO, COW, 'lotus')
      hline(lg, 0.645, 3, CO)
      hline(lg, 0.655, 5, CO)
      ruyi(lg, 0.665, 0.83, 6, CO, COW, 5)
      hline(lg, 0.836, 5, CO)
      meander(lg, 0.842, 0.888, 22, CO)
      hline(lg, 0.894, 4, CO)
      hline(lg, 0.94, 3, CO)
      hline(lg, 0.975, 5, CO)
    })
  } else if (id === 'fencai') {
    g.fillStyle = '#f7f3ec'
    g.fillRect(0, 0, TW, TH)
    glazeNoise(g, seed, [232, 226, 214], [255, 253, 248], 0.3)
    const PK = '#c23a62'
    const GR = '#5f9a63'
    hline(g, 0.03, 4, PK)
    ruyi(g, 0.04, 0.1, 12, GR, 'rgba(160,210,170,0.6)', 3)
    hline(g, 0.108, 3, PK)
    // 三朵大牡丹 + 枝叶
    const { top, bot } = band(0.12, 0.49)
    const yc = (top + bot) / 2
    g.strokeStyle = '#6b4a2e'
    g.lineWidth = 7
    g.beginPath()
    for (let x = 0; x <= TW; x += 8) {
      const yy = yc + (bot - top) * 0.28 * Math.sin((x / TW) * TAU * 3 + 0.6)
      if (x) g.lineTo(x, yy)
      else g.moveTo(x, yy)
    }
    g.stroke()
    const rr = K.rng(seed + 3)
    for (let i = 0; i < 26; i += 1) {
      const x = rr() * TW
      leafAt(g, x, yc + (rr() - 0.5) * (bot - top) * 0.7, 70 + rr() * 50, 22 + rr() * 10, rr() * TAU, i % 3 ? '#6aa86a' : '#3f7d4a', '#2c5a35')
    }
    for (const u of [1 / 6, 1 / 2, 5 / 6]) peony(g, u * TW, yc - (bot - top) * 0.05, (bot - top) * 0.26, '#b0264f', '#fbd3df', 'rgba(150,40,70,0.55)')
    for (const u of [0.0, 1 / 3, 2 / 3, 1]) peony(g, u * TW, yc + (bot - top) * 0.25, (bot - top) * 0.11, '#d4567c', '#ffe3ea', 'rgba(150,40,70,0.4)')
    hline(g, 0.5, 3, PK)
    leaves(g, 0.52, 0.86, 10, '#4f8a57', 'rgba(170,215,170,0.55)', 3)
    meander(g, 0.88, 0.935, 20, PK)
    hline(g, 0.96, 5, '#c79a45')
    hfill(g, 0.975, 1, '#c79a45')
  } else if (id === 'jihong') {
    vgrad(g, [
      [0, '#6e0a16'],
      [0.35, '#8e1222'],
      [0.75, '#a71f30'],
      [0.95, '#b8384a'],
      [1, '#b8384a']
    ])
    glazeNoise(g, seed, [70, 6, 14], [196, 60, 72], 0.5)
    streaks(g, seed, '#5a0710', 0.35, 30)
    // 灯草边：口沿釉薄露白
    const gr = g.createLinearGradient(0, Y(0.94), 0, Y(1))
    gr.addColorStop(0, 'rgba(244,234,222,0)')
    gr.addColorStop(1, 'rgba(244,234,222,1)')
    g.fillStyle = gr
    g.fillRect(0, Y(1), TW, Y(0.94) - Y(1))
    hfill(g, 0, 0.02, '#efe6d8')
    hline(g, 0.021, 3, '#5a0710')
    hfill(g, 0.985, 1, '#7a0e1a')
    rough = 0.24
  } else if (id === 'longquan') {
    vgrad(g, [
      [0, '#6f9e80'],
      [0.5, '#86b394'],
      [1, '#94bfa1']
    ])
    glazeNoise(g, seed, [96, 140, 112], [176, 210, 186], 0.4)
    for (const yr of [0.29, 0.58, 0.64]) {
      hline(g, yr, 10, 'rgba(214,236,218,0.55)')
      hline(g, yr, 4, 'rgba(236,248,238,0.6)')
    }
    footRing(g)
    rough = 0.36
    clear = 0.85
  } else if (id === 'huangyou') {
    g.fillStyle = '#e2b02a'
    g.fillRect(0, 0, TW, TH)
    glazeNoise(g, seed, [196, 140, 20], [250, 210, 90], 0.4)
    const GN = '#245a2b'
    const GW = 'rgba(76,140,70,0.75)'
    hline(g, 0.03, 5, GN)
    scroll(g, 0.05, 0.6, 3, GN, GW, 'lotus', { leaf: 'rgba(60,120,60,0.85)' })
    hline(g, 0.615, 5, GN)
    petals(g, 0.635, 0.705, 12, GN, GW, true, 4)
    leaves(g, 0.72, 0.9, 10, GN, GW, 4)
    hline(g, 0.91, 4, GN)
    meander(g, 0.925, 0.975, 20, GN)
    footRing(g)
  } else if (id === 'wujin') {
    g.fillStyle = '#121214'
    g.fillRect(0, 0, TW, TH)
    glazeNoise(g, seed, [8, 8, 9], [58, 44, 34], 0.35)
    const GD = '#d6ab52'
    both((c, colr) => {
      hline(c, 0.04, 5, colr)
      petals(c, 0.06, 0.15, 16, colr, null, false, 3)
      hline(c, 0.16, 3, colr)
      scroll(c, 0.18, 0.74, 3, colr, colr === '#ffffff' ? '#ffffff' : 'rgba(214,171,82,0.85)', 'lotus', { lw: 4 })
      hline(c, 0.755, 3, colr)
      ruyi(c, 0.765, 0.86, 8, colr, null, 3)
      hline(c, 0.87, 3, colr)
      hline(c, 0.93, 3, colr)
      hfill(c, 0.97, 1, colr)
    }, GD)
    rough = 0.2
  } else if (id === 'dehua') {
    vgrad(g, [
      [0, '#efe5cf'],
      [1, '#f6efe0']
    ])
    glazeNoise(g, seed, [226, 214, 188], [255, 251, 240], 0.3)
    g.globalAlpha = 0.22
    scroll(g, 0.2, 0.62, 3, '#c9b48a', 'rgba(220,204,170,0.6)', 'lotus')
    g.globalAlpha = 1
    rough = 0.38
    clear = 0.8
    env = 0.85
  } else if (id === 'falang') {
    g.fillStyle = '#2aa190'
    g.fillRect(0, 0, TW, TH)
    glazeNoise(g, seed, [20, 120, 106], [90, 200, 182], 0.35)
    const GD = '#e2bd5a'
    both((c, colr) => {
      hfill(c, 0.0, 0.03, colr)
      petals(c, 0.035, 0.085, 18, colr, null, false, 3)
      hline(c, 0.092, 4, colr)
      scroll(c, 0.1, 0.43, 4, colr, null, 'none', { lw: 4, leaf: colr })
      hline(c, 0.435, 4, colr)
      ruyi(c, 0.44, 0.505, 10, colr, null, 3)
      leaves(c, 0.52, 0.9, 12, colr, null, 3)
      hline(c, 0.92, 4, colr)
      hfill(c, 0.955, 1, colr)
    }, GD)
    // 粉彩花：每个弯里一朵粉的、一朵黄的
    const { top, bot } = band(0.1, 0.43)
    const yc = (top + bot) / 2
    for (let k = 0; k < 8; k += 1) {
      const x = ((k + 0.25 + (k % 2) * 0.0) * TW) / 8
      peony(g, x, yc + (k % 2 ? 1 : -1) * (bot - top) * 0.06, (bot - top) * 0.2, k % 2 ? '#e0a21e' : '#c7356a', k % 2 ? '#fff0b8' : '#ffd6e2', 'rgba(110,40,40,0.45)')
    }
  } else if (id === 'jun') {
    vgrad(g, [
      [0, '#5f1f4f'],
      [0.4, '#7e2c62'],
      [0.85, '#94406f'],
      [1, '#7a4a5a']
    ])
    glazeNoise(g, seed, [70, 20, 60], [170, 80, 130], 0.5)
    streaks(g, seed, '#8fb7da', 0.55, 22)
    streaks(g, seed + 3, '#c7d9ea', 0.25, 34)
    // 口沿釉薄露出胎色
    const gr = g.createLinearGradient(0, Y(0.95), 0, Y(1))
    gr.addColorStop(0, 'rgba(120,80,60,0)')
    gr.addColorStop(1, 'rgba(120,80,60,0.9)')
    g.fillStyle = gr
    g.fillRect(0, Y(1), TW, Y(0.95) - Y(1))
    footRing(g)
    rough = 0.26
  } else {
    g.fillStyle = '#f2f2f2'
    g.fillRect(0, 0, TW, TH)
  }
  // 口里一条（v > VS）：口沿内壁的釉色，取口沿下面那一截的颜色
  const inner = g.getImageData(TW / 2, Math.round(Y(0.9)), 1, 1).data
  g.fillStyle = id === 'qinghua' || id === 'fencai' || id === 'dehua' ? '#f3f2ee' : `rgb(${inner[0]},${inner[1]},${inner[2]})`
  g.fillRect(0, 0, TW, Math.ceil((1 - VS) * TH) + 1)
  return { col, gold, rough, clear, env }
}

/** 描金遮罩 → 金属度 / 粗糙度贴图（three：B = 金属度，G = 粗糙度） */
function goldMR(mask, rough) {
  const W = 1024
  const c = K.mkCanvas(W, W)
  const g = c.getContext('2d')
  g.drawImage(mask, 0, 0, W, W)
  const im = g.getImageData(0, 0, W, W)
  const d = im.data
  for (let i = 0; i < d.length; i += 4) {
    const m = d[i + 3] / 255
    d[i] = 0
    d[i + 1] = Math.round(255 * K.lerp(rough, 0.24, m))
    d[i + 2] = Math.round(255 * m)
    d[i + 3] = 255
  }
  g.putImageData(im, 0, 0)
  return c
}

/** 人的身高（米）；瓶子放大到比人高一截（梅瓶 1.42 × 1.72 ≈ 2.45 米），站在它前面的人显得小 */
export const PERSON_H = 1.74
const VASE_SCALE = 1.72

const vaseCache = new Map()
/** 一件瓷器（贴图同一个 id 只画一次）；网格按 VASE_SCALE 放大，h / w / depth 都是放大后的米数 */
export function makeVase(id, seed) {
  const shape = VASE_SHAPE[id] || 'meiping'
  const vg = vaseGeometry(shape)
  let tex = vaseCache.get(id)
  if (!tex) {
    const p = paintVase(id, seed)
    tex = { map: K.canvasTex(p.col), mr: p.gold ? K.canvasTex(goldMR(p.gold, p.rough), { color: false }) : null, rough: p.rough, clear: p.clear, env: p.env }
    vaseCache.set(id, tex)
  }
  const mat = new THREE.MeshPhysicalMaterial({
    map: tex.map,
    roughness: tex.mr ? 1 : tex.rough,
    metalness: tex.mr ? 1 : 0,
    ...(tex.mr ? { roughnessMap: tex.mr, metalnessMap: tex.mr } : {}),
    clearcoat: tex.clear,
    clearcoatRoughness: 0.06,
    envMapIntensity: tex.env
  })
  mat.userData.envI = tex.env
  const mesh = new THREE.Mesh(vg.geo, mat)
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.scale.setScalar(VASE_SCALE)
  const group = new THREE.Group()
  group.add(mesh)
  return {
    kind: 'vase',
    id,
    group,
    mesh,
    geo: vg.geo,
    meshScale: VASE_SCALE,
    mat,
    mats: [mat],
    h: vg.H * VASE_SCALE,
    w: vg.maxR * VASE_SCALE,
    depth: vg.maxR * VASE_SCALE,
    spin: true,
    setLevel() { },
    setClip(planes) {
      mat.clippingPlanes = planes
      mat.side = planes ? THREE.DoubleSide : THREE.FrontSide
      mat.needsUpdate = true
    }
  }
}

// ── 金属 ─────────────────────────────────────────────────────────────

/** 金属的样子：颜色、粗糙度、金属度、彩虹膜（铋 / 钛）、锈（青铜的铜绿） */
const METALS = {
  gold: { col: '#ffc35a', rough: 0.13, metal: 1, mottle: 0.05 },
  silver: { col: '#f2f1ee', rough: 0.11, metal: 1, mottle: 0.05 },
  copper: { col: '#ec8a5e', rough: 0.2, metal: 1, mottle: 0.05, hammer: true },
  bronze: { col: '#b08348', rough: 0.32, metal: 1, mottle: 0.1, patina: '#4f8f72' },
  bismuth: { col: '#dcd8e4', rough: 0.14, metal: 1, mottle: 0.03, irid: [180, 700], hopper: true },
  titanium: { col: '#4a63d6', rough: 0.2, metal: 1, mottle: 0.05, anod: true, irid: [420, 620] },
  lead: { col: '#939ba5', rough: 0.42, metal: 0.85, mottle: 0.1, oxide: true }
}

/**
 * 金属表面贴图：颜色（刻字的地方深一点）、金属度 / 粗糙度（铜绿、警示贴纸不是金属）、凹凸（刻字凹进去）。
 * draw(g, w, h, mask) 往颜色画布上写字 / 贴贴纸；mask 画布上同时画「凹下去」（白）。sticker(g) 画非金属的部分（白 = 非金属）。
 */
function metalSurface(key, seed, w, h, draw) {
  const M = METALS[key] || METALS.gold
  const col = K.mkCanvas(w, h)
  const g = K.ctx2d(col)
  const base = rgb(M.col)
  // 底色 + 斑驳
  const nz = noiseCanvas(128, 128, 5, 5, 4, seed + 41, (v, u, vv, o) => {
    let c = base.map((x) => x * (1 - M.mottle + v * M.mottle * 2))
    if (M.anod) {
      // 阳极氧化：蓝 → 紫 → 金的热色带
      const t = K.clamp(v * 1.4 - 0.2 + u * 0.25, 0, 1)
      const A = rgb('#3f5fd8')
      const B = rgb('#7a49c8')
      const C = rgb('#d6b75c')
      c = t < 0.6 ? A.map((x, i) => K.lerp(x, B[i], t / 0.6)) : B.map((x, i) => K.lerp(x, C[i], (t - 0.6) / 0.4))
    }
    o[0] = c[0]
    o[1] = c[1]
    o[2] = c[2]
    o[3] = 255
  })
  g.drawImage(nz, 0, 0, w, h)
  const engr = K.mkCanvas(w, h)
  const eg = K.ctx2d(engr)
  eg.fillStyle = '#000'
  eg.fillRect(0, 0, w, h)
  const paintMask = K.mkCanvas(w, h)
  const pg = K.ctx2d(paintMask)
  // 青铜：铜绿（不是金属、粗糙）
  if (M.patina) {
    const pat = noiseCanvas(128, 128, 6, 6, 4, seed + 52, (v, u, vv, o) => {
      const a = K.smooth(K.clamp((v - 0.52) * 5, 0, 1))
      const c = rgb(M.patina)
      o[0] = c[0]
      o[1] = c[1]
      o[2] = c[2]
      o[3] = 255 * a * 0.92
    })
    g.drawImage(pat, 0, 0, w, h)
    pg.drawImage(pat, 0, 0, w, h)
  }
  if (M.oxide) {
    const r = K.rng(seed + 61)
    g.fillStyle = 'rgba(214,218,222,0.14)'
    pg.fillStyle = 'rgba(255,255,255,0.35)'
    for (let i = 0; i < 70; i += 1) {
      const x = r() * w
      const y = r() * h
      const rr = 3 + r() * 9
      g.beginPath()
      g.arc(x, y, rr, 0, TAU)
      g.fill()
      pg.beginPath()
      pg.arc(x, y, rr, 0, TAU)
      pg.fill()
    }
  }
  // 铋：漏斗晶体那种一圈圈台阶（凹凸）
  if (M.hopper) {
    eg.strokeStyle = 'rgba(255,255,255,0.3)'
    const r = K.rng(seed + 71)
    const s = Math.min(w, h)
    for (let i = 0; i < 3; i += 1) {
      const cx = (0.15 + r() * 0.7) * w
      const cy = (0.2 + r() * 0.6) * h
      for (let k = 1; k < 6; k += 1) {
        eg.lineWidth = 7
        const d = k * s * 0.07
        eg.strokeRect(cx - d, cy - d, d * 2, d * 2)
      }
    }
  }
  if (M.hammer) {
    const r = K.rng(seed + 81)
    eg.fillStyle = 'rgba(255,255,255,0.05)'
    for (let i = 0; i < 60; i += 1) {
      eg.beginPath()
      eg.arc(r() * w, r() * h, 10 + r() * 18, 0, TAU)
      eg.fill()
    }
  }
  if (draw) draw(g, eg, pg, w, h, M)
  // 金属度 / 粗糙度：B = 金属度，G = 粗糙度；刻字的地方粗一点，贴纸 / 铜绿不是金属
  const mr = K.mkCanvas(w, h)
  const mg = mr.getContext('2d')
  mg.drawImage(engr, 0, 0)
  const md = mg.getImageData(0, 0, w, h)
  const pd = pg.getImageData(0, 0, w, h).data
  const d = md.data
  for (let i = 0; i < d.length; i += 4) {
    const e = d[i] / 255
    const p = pd[i + 3] / 255
    d[i + 1] = Math.round(255 * K.clamp(K.lerp(M.rough + e * 0.28, 0.75, p), 0, 1))
    d[i + 2] = Math.round(255 * M.metal * (1 - p))
    d[i] = 0
    d[i + 3] = 255
  }
  mg.putImageData(md, 0, 0)
  // 凹凸：刻字凹下去（黑 = 低）
  const bump = K.mkCanvas(w, h)
  const bg = K.ctx2d(bump)
  bg.fillStyle = '#fff'
  bg.fillRect(0, 0, w, h)
  bg.filter = 'blur(2px) invert(1)'
  bg.drawImage(engr, 0, 0)
  bg.filter = 'none'
  return { col, mr, bump, M }
}

/**
 * 金属单独用一张亮的柔光箱反射环境：金属几乎全靠反射，暗场 / 红场的环境太暗，金子会发褐、银子发灰。
 * 预览和导出可以同时创建场景，PMREM 属于创建它的 WebGL 上下文。
 */
export function createMetalLighting(tex) {
  const materials = new Set()
  const yuanbao = new Map()
  return {
    tex, materials, yuanbao,
    setLevel(k) {
      for (const m of materials) m.envMapIntensity = (m.userData.envI ?? 1.5) * k
    },
    dispose() {
      materials.clear()
      yuanbao.clear()
    }
  }
}

function metalMaterial(surf, metal, o = {}) {
  const M = surf.M
  const m = new THREE.MeshPhysicalMaterial({
    map: K.canvasTex(surf.col),
    metalnessMap: K.canvasTex(surf.mr, { color: false }),
    roughnessMap: K.canvasTex(surf.mr, { color: false }),
    bumpMap: K.canvasTex(surf.bump, { color: false }),
    bumpScale: o.bump ?? 2.2,
    metalness: 1,
    roughness: 1,
    envMapIntensity: 1.25,
    clearcoat: M.patina || M.oxide ? 0 : 0.25,
    clearcoatRoughness: 0.2
  })
  // 金属自己挂反射环境（场景的 environment / environmentIntensity 只管没挂 envMap 的材质）
  m.userData.envI = M.oxide ? 1.1 : 1.35
  if (metal?.tex) m.envMap = metal.tex
  m.envMapIntensity = m.userData.envI
  metal?.materials.add(m)
  if (M.irid) {
    m.iridescence = M.anod ? 0.55 : 1
    m.iridescenceIOR = 1.7
    m.iridescenceThicknessRange = M.irid
    m.iridescenceThicknessMap = K.canvasTex(
      noiseCanvas(256, 256, 2, 2, 3, 913, (v, u, vv, o2) => {
        o2[0] = 0
        o2[1] = 255 * v
        o2[2] = 0
        o2[3] = 255
      }),
      { color: false }
    )
  }
  return m
}

/** 刻字（凹下去）：颜色画布上压暗、凹凸画布上画白 */
function engrave(g, eg, text, x, y, px, kind = 'serif', o = {}) {
  for (const c of [g, eg]) {
    c.save()
    c.translate(x, y)
    if (o.sx) c.scale(o.sx, 1)
    c.font = K.fontCss(kind, px, o.weight)
    c.textAlign = o.align || 'center'
    c.textBaseline = 'middle'
    if (c === g) {
      c.fillStyle = o.ink || 'rgba(60,36,6,0.42)'
      c.fillText(text, 0, 0)
      c.fillStyle = 'rgba(255,255,255,0.22)'
      c.fillText(text, -px * 0.02, -px * 0.025)
    } else {
      c.fillStyle = '#fff'
      c.fillText(text, 0, 0)
    }
    c.restore()
  }
}

/** 骷髅 + 交叉骨（有毒的警示，画在贴纸上） */
export function skull(g, x, y, s, col, hole = null) {
  g.save()
  g.translate(x, y)
  g.fillStyle = col
  // 交叉骨
  for (const a of [0.7, -0.7]) {
    g.save()
    g.rotate(a)
    g.fillRect(-s * 0.62, s * 0.3 - s * 0.06, s * 1.24, s * 0.12)
    for (const ex of [-0.62, 0.62]) {
      g.beginPath()
      g.arc(ex * s, s * 0.3 - s * 0.07, s * 0.08, 0, TAU)
      g.arc(ex * s, s * 0.3 + s * 0.07, s * 0.08, 0, TAU)
      g.fill()
    }
    g.restore()
  }
  // 头
  g.beginPath()
  g.ellipse(0, -s * 0.12, s * 0.38, s * 0.36, 0, 0, TAU)
  g.fill()
  g.fillRect(-s * 0.2, s * 0.12, s * 0.4, s * 0.2)
  // 眼窝 / 鼻子 / 牙缝：给了底色就用底色画（不挖穿贴图），没给才挖透明
  if (hole) g.fillStyle = hole
  else g.globalCompositeOperation = 'destination-out'
  for (const ex of [-0.15, 0.15]) {
    g.beginPath()
    g.ellipse(ex * s, -s * 0.12, s * 0.1, s * 0.11, 0, 0, TAU)
    g.fill()
  }
  g.beginPath()
  g.moveTo(0, s * 0.0)
  g.lineTo(-s * 0.05, s * 0.09)
  g.lineTo(s * 0.05, s * 0.09)
  g.fill()
  for (const tx of [-0.1, 0, 0.1]) g.fillRect(tx * s - s * 0.012, s * 0.15, s * 0.024, s * 0.14)
  g.restore()
}
/** 有毒贴纸：黄底黑框三角 + 骷髅 + 「有毒」（贴纸不是金属） */
function toxicSticker(g, pg, x, y, s) {
  for (const c of [g, pg]) {
    c.save()
    c.translate(x, y)
    c.beginPath()
    c.moveTo(0, -s * 0.62)
    c.lineTo(s * 0.62, s * 0.42)
    c.lineTo(-s * 0.62, s * 0.42)
    c.closePath()
    c.fillStyle = c === g ? '#f2c230' : '#fff'
    c.fill()
    if (c === g) {
      c.lineWidth = s * 0.07
      c.lineJoin = 'round'
      c.strokeStyle = '#151515'
      c.stroke()
    }
    c.restore()
  }
  skull(g, x, y + s * 0.05, s * 0.48, '#151515', '#f2c230')
  for (const c of [g, pg]) {
    c.fillStyle = c === g ? '#c8161d' : '#fff'
    c.fillRect(x - s * 0.62, y + s * 0.5, s * 1.24, s * 0.36)
  }
  g.font = K.fontCss('bold', s * 0.27)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = '#fff'
  g.fillText('有毒', x, y + s * 0.685)
}

/**
 * 金属锭：前视梯形（下宽上窄）+ 倒角挤出；正面刻字（铅锭贴有毒警示）。
 * stand = 立起来的大锭（像一块碑，2.3 米高，比站在前面的人高）：字刻在上面那一截（人挡不住的地方）。
 */
export function makeIngot(slot, seed, scale = 1, stand = false, metal) {
  if (stand) return makeStele(slot, seed, metal)
  const key = slot.id
  const wb = 0.86
  const wt = 0.68
  const h = 0.32
  const depth = 0.4
  const sh = new THREE.Shape()
  const r = 0.025
  sh.moveTo(-wb / 2 + r, 0)
  sh.lineTo(wb / 2 - r, 0)
  sh.quadraticCurveTo(wb / 2, 0, wb / 2 - 0.004, r)
  sh.lineTo(wt / 2 + 0.004, h - r)
  sh.quadraticCurveTo(wt / 2, h, wt / 2 - r, h)
  sh.lineTo(-wt / 2 + r, h)
  sh.quadraticCurveTo(-wt / 2, h, -wt / 2 - 0.004, h - r)
  sh.lineTo(-wb / 2 + 0.004, r)
  sh.quadraticCurveTo(-wb / 2, 0, -wb / 2 + r, 0)
  const bev = 0.026
  let geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: bev, bevelSize: bev * 0.8, bevelSegments: 4, curveSegments: 6 })
  geo.translate(0, bev * 0.8, -depth / 2)
  geo = K.splitCaps(geo, (x, y) => [(x + wb / 2) / wb, y / h])
  const W = 1024
  const H = 384
  const front = metalSurface(key, seed + 1, W, H, (g, eg, pg, w, hh) => {
    const toxic = Boolean(slot.toxic)
    // 正面是下宽上窄的梯形：字往里收，别碰到斜边
    const cx = toxic ? w * 0.4 : w * 0.52
    const two = slot.short.length > 1
    engrave(g, eg, slot.short, cx - (slot.symbol ? w * 0.11 : 0), hh * 0.52, hh * (two ? 0.36 : 0.46), 'serif', { sx: two ? 0.85 : 1 })
    if (slot.symbol) {
      engrave(g, eg, slot.symbol, cx + w * 0.13, hh * 0.42, hh * (slot.symbol.length > 2 ? 0.15 : 0.21), 'plate')
      if (slot.number) engrave(g, eg, String(slot.number), cx + w * 0.13, hh * 0.68, hh * 0.13, 'mono')
    }
    // 边框一圈凹线
    eg.strokeStyle = 'rgba(255,255,255,0.6)'
    eg.lineWidth = 5
    eg.strokeRect(w * 0.12, hh * 0.1, w * 0.76, hh * 0.8)
    g.strokeStyle = 'rgba(40,30,20,0.25)'
    g.lineWidth = 5
    g.strokeRect(w * 0.12, hh * 0.1, w * 0.76, hh * 0.8)
    if (toxic) toxicSticker(g, pg, w * 0.72, hh * 0.44, hh * 0.5)
  })
  const plain = metalSurface(key, seed + 2, 512, 256, null)
  const mFront = metalMaterial(front, metal)
  const mPlain = metalMaterial(plain, metal)
  const mesh = new THREE.Mesh(geo, [mFront, mPlain, mPlain])
  mesh.castShadow = true
  mesh.receiveShadow = true
  const group = new THREE.Group()
  mesh.scale.setScalar(scale)
  group.add(mesh)
  return { kind: 'ingot', id: key, group, mesh, mats: [mFront, mPlain], h: (h + bev * 1.6) * scale, w: (wb / 2 + bev) * scale, depth: (depth / 2 + bev) * scale, spin: true, setLevel() { }, setClip: clipFn([mFront, mPlain]) }
}

/** 立着的大金属锭（碑形，下宽上窄）：上面那一截竖着刻名字、符号、序号，有毒的贴警示（人站在前面挡住下半截） */
function makeStele(slot, seed, metal) {
  const key = slot.id
  const wb = 1.15
  const wt = 0.92
  const h = 2.3
  const depth = 0.42
  const r = 0.04
  const sh = new THREE.Shape()
  sh.moveTo(-wb / 2 + r, 0)
  sh.lineTo(wb / 2 - r, 0)
  sh.quadraticCurveTo(wb / 2, 0, wb / 2 - 0.002, r)
  sh.lineTo(wt / 2 + 0.002, h - r)
  sh.quadraticCurveTo(wt / 2, h, wt / 2 - r, h)
  sh.lineTo(-wt / 2 + r, h)
  sh.quadraticCurveTo(-wt / 2, h, -wt / 2 - 0.002, h - r)
  sh.lineTo(-wb / 2 + 0.002, r)
  sh.quadraticCurveTo(-wb / 2, 0, -wb / 2 + r, 0)
  const bev = 0.035
  let geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: bev, bevelSize: bev * 0.8, bevelSegments: 4, curveSegments: 6 })
  geo.translate(0, bev * 0.8, -depth / 2)
  geo = K.splitCaps(geo, (x, y) => [(x + wb / 2) / wb, y / h])
  const W = 600
  const H = 1200
  const front = metalSurface(key, seed + 4, W, H, (g, eg, pg, w, hh) => {
    const toxic = Boolean(slot.toxic)
    // 上面 26%：大字 + 符号；有毒的大字靠左、警示贴在右
    const two = slot.short.length > 1
    const cx = toxic ? w * 0.36 : w * 0.5
    engrave(g, eg, slot.short, cx, hh * 0.1, hh * (two ? 0.085 : 0.11), 'serif', { sx: two ? 0.8 : 1 })
    if (slot.symbol) engrave(g, eg, `${slot.symbol}${slot.number ? ` ${slot.number}` : ''}`, cx, hh * 0.205, hh * 0.04, 'plate')
    eg.strokeStyle = 'rgba(255,255,255,0.6)'
    eg.lineWidth = 6
    eg.strokeRect(w * 0.14, hh * 0.03, w * 0.72, hh * 0.94)
    g.strokeStyle = 'rgba(40,30,20,0.25)'
    g.lineWidth = 6
    g.strokeRect(w * 0.14, hh * 0.03, w * 0.72, hh * 0.94)
    if (toxic) toxicSticker(g, pg, w * 0.7, hh * 0.13, w * 0.24)
  })
  const plain = metalSurface(key, seed + 5, 512, 512, null)
  const mFront = metalMaterial(front, metal, { bump: 2.6 })
  const mPlain = metalMaterial(plain, metal)
  const mesh = new THREE.Mesh(geo, [mFront, mPlain, mPlain])
  mesh.castShadow = true
  mesh.receiveShadow = true
  const group = new THREE.Group()
  group.add(mesh)
  return { kind: 'ingot', id: key, group, mesh, mats: [mFront, mPlain], h: h + bev * 1.6, w: wb / 2 + bev, depth: depth / 2 + bev, spin: false, setLevel() { }, setClip: clipFn([mFront, mPlain]) }
}

function clipFn(mats) {
  return (planes) => {
    for (const m of mats) {
      m.clippingPlanes = planes
      m.side = planes ? THREE.DoubleSide : THREE.FrontSide
      m.needsUpdate = true
    }
  }
}

/**
 * 元宝：参数曲面（绕一圈 θ × 从底到顶的行）：船形的身子（两头翘起的「耳朵」）→ 口沿 → 往里的斜坡 → 中间隆起的圆顶。
 * UV：u = θ / 2π（正面 +z 在 u = 0.25），v = 行号（身子 0..0.48、口沿、斜坡、圆顶 0.785..1）。
 */
const YB_ROWS = { body: 34, lip: 6, slope: 14, dome: 16 }
function yuanbaoGeometry() {
  const NU = 160
  const a = 0.5
  const b = 0.3
  const hm = 0.19
  const he = 0.44
  const rd = 0.17
  const yv = 0.14
  const hd = 0.26
  const rimH = (c) => hm + (he - hm) * Math.pow(Math.abs(c), 2.4)
  const phiMax = Math.PI * 0.6
  const etaN = 1 - Math.cos(phiMax)
  const body = (th, t) => {
    const c = Math.cos(th)
    const s = Math.sin(th)
    let rho
    let eta
    if (t < 0.22) {
      rho = 0.7 * (t / 0.22)
      eta = 0.02 * (t / 0.22) ** 2
    } else {
      const ph = ((t - 0.22) / 0.78) * phiMax
      rho = 0.7 + 0.3 * Math.sin(ph)
      eta = 0.02 + (0.98 * (1 - Math.cos(ph))) / etaN
    }
    const H = rimH(c)
    const flare = 1 + 0.2 * eta * eta * Math.pow(Math.abs(c), 4)
    return [a * rho * c * flare, H * eta, b * rho * s * (1 - 0.15 * eta * eta * c * c)]
  }
  const rows = []
  const R = YB_ROWS
  const total = R.body + R.lip + R.slope + R.dome
  const vOf = []
  for (let j = 0; j < R.body; j += 1) rows.push((th) => body(th, j / (R.body - 1)))
  for (let j = 1; j <= R.lip; j += 1) {
    const s = j / R.lip
    rows.push((th) => {
      const p = body(th, 1)
      const H = rimH(Math.cos(th))
      return [p[0] * (1 - 0.08 * s), H + 0.022 * Math.sin(Math.PI * s) - 0.02 * s, p[2] * (1 - 0.08 * s)]
    })
  }
  for (let j = 1; j <= R.slope; j += 1) {
    const u = j / R.slope
    rows.push((th) => {
      const p = body(th, 1)
      const H = rimH(Math.cos(th)) - 0.02
      const bx = rd * 1.12 * Math.cos(th)
      const bz = rd * Math.sin(th)
      const k = K.smooth(u)
      return [K.lerp(p[0] * 0.92, bx, k), yv + (H - yv) * (1 - u) * (1 - u), K.lerp(p[2] * 0.92, bz, k)]
    })
  }
  for (let j = 1; j <= R.dome; j += 1) {
    const ps = (j / R.dome) * (Math.PI / 2)
    rows.push((th) => [rd * 1.12 * Math.cos(th) * Math.cos(ps), yv + hd * Math.sin(ps), rd * Math.sin(th) * Math.cos(ps)])
  }
  for (let j = 0; j < total; j += 1) vOf.push(j / (total - 1))
  const pos = []
  const uv = []
  for (let j = 0; j < total; j += 1) {
    for (let i = 0; i <= NU; i += 1) {
      const th = (i / NU) * TAU
      const p = rows[j](th)
      pos.push(p[0], p[1], p[2])
      uv.push(i / NU, vOf[j])
    }
  }
  const idx = []
  const W = NU + 1
  for (let j = 0; j < total - 1; j += 1) {
    for (let i = 0; i < NU; i += 1) {
      const p0 = j * W + i
      const p1 = p0 + 1
      const p2 = p0 + W
      const p3 = p2 + 1
      idx.push(p0, p2, p1, p1, p2, p3)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  // 接缝那一列（θ = 0 和 2π）法线取平均
  const n = geo.attributes.normal
  for (let j = 0; j < total; j += 1) {
    const a0 = j * W
    const a1 = j * W + NU
    const x = n.getX(a0) + n.getX(a1)
    const y = n.getY(a0) + n.getY(a1)
    const z = n.getZ(a0) + n.getZ(a1)
    const l = Math.hypot(x, y, z) || 1
    n.setXYZ(a0, x / l, y / l, z / l)
    n.setXYZ(a1, x / l, y / l, z / l)
  }
  // 底面中心那一圈退化：法线朝下
  for (let i = 0; i <= NU; i += 1) n.setXYZ(i, 0, -1, 0)
  // 顶点那一圈：朝上
  for (let i = 0; i <= NU; i += 1) n.setXYZ((total - 1) * W + i, 0, 1, 0)
  n.needsUpdate = true
  // 绕 y 转一下：正面（θ = π/2，+z）要对着镜头 —— 参数里 z = b·sinθ，本来就是 +z，不用转
  return { geo, h: yv + hd, w: a * 1.2 }
}
let ybGeo = null
/** 金元宝 / 银元宝：圆顶正面刻「金 / 银」，身子正面刻符号；small = 元宝雨里的小元宝（不刻字） */
export function makeYuanbao(slot, seed, scale = 1.15, small = false, metal) {
  const ybTexCache = metal?.yuanbao ?? new Map()
  if (!ybGeo) ybGeo = yuanbaoGeometry()
  const key = slot.id
  const ck = JSON.stringify(small ? [key] : [key, slot.short, slot.symbol])
  let mat = ybTexCache.get(ck)
  if (!mat) {
    const W = 2048
    const H = 2048
    const surf = metalSurface(key, seed + 3, W, H, small ? null : (g, eg) => {
      // 圆顶正面：u = 0.25，v ≈ 0.875（圆顶这一圈周长 ≈ 2π·0.14 ≈ 0.86，竖向 0.215 的 v 对应 ≈ 0.41 长）
      const vDome = 0.872
      const cy = (1 - vDome) * H
      // 正面那一段 u 往右增大 = 往镜头左边走，字要左右翻过来写
      engrave(g, eg, slot.short, 0.25 * W, cy, H * 0.085, 'serif', { sx: -1.15, ink: 'rgba(90,50,0,0.5)' })
      // 身子正面：符号 + 成色
      const vBody = 0.27
      const by = (1 - vBody) * H
      const fine = slot.id === 'gold' ? '足金' : '纹银'
      const label = slot.symbol ? `${slot.symbol} ${fine}` : slot.short
      engrave(g, eg, label, 0.25 * W, by, H * 0.05, 'serif', { sx: -0.55, ink: 'rgba(90,50,0,0.45)' })
      // 身子左右两侧再各刻一处（人站在正前方时挡住中间，两边还看得到）：镜头左边「金 / 银」，右边「符号 + 成色」
      engrave(g, eg, slot.short, (0.25 + 0.085) * W, (1 - 0.3) * H, H * 0.075, 'serif', { sx: -0.62, ink: 'rgba(90,50,0,0.5)' })
      engrave(g, eg, slot.symbol || fine, (0.25 - 0.085) * W, (1 - 0.3) * H, H * 0.06, 'plate', { sx: -0.62, ink: 'rgba(90,50,0,0.5)' })
    })
    mat = metalMaterial(surf, metal, { bump: 1.6 })
    ybTexCache.set(ck, mat)
  }
  const mesh = new THREE.Mesh(ybGeo.geo, mat)
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.scale.setScalar(scale)
  const group = new THREE.Group()
  group.add(mesh)
  return { kind: 'yuanbao', id: key, group, mesh, mats: [mat], h: (ybGeo.h + 0.02) * scale, w: ybGeo.w * scale, depth: 0.31 * scale, spin: true, setLevel() { }, setClip: clipFn([mat]) }
}

/** 一对里的元宝放多大：高 ≈ 2 米、宽 ≈ 6 米，比站在前面的人还高还宽 */
const YB_PAIR = 4.8
/** 台上的一件东西（瓷器 / 元宝 / 锭）。pair = 前面要站人：金属换成比人大的样子（巨型元宝、立着的大锭） */
export function makeItem(slot, seed, o = {}, metal) {
  if (slot.itemKind === 'vase') return makeVase(slot.id, seed)
  if (slot.itemKind === 'yuanbao') return makeYuanbao(slot, seed, o.scale ?? (o.pair ? YB_PAIR : 1.5), Boolean(o.small), metal)
  return makeIngot(slot, seed, o.scale ?? 1.2, Boolean(o.pair), metal)
}

/**
 * 一个出场：一件东西 +（给了人）站在它正前方的人 —— 「一对」。
 * 东西放在圆台中心稍靠后，人站在东西前面一点；返回 { group（原点 = 台面中心）, item, person, holder（东西的位置，碎片挂这里）,
 * spinGroup（能自己转的那一层：只有瓶子在有人时也转，大元宝 / 立锭有人时不转免得扫到人）, h 最高, w 最宽的半宽, foot 占地半径 }。
 */
export function makePair(slot, seed, pm, metal) {
  const pair = Boolean(pm)
  const item = makeItem(slot, seed, { pair }, metal)
  const group = new THREE.Group()
  const holder = new THREE.Group()
  group.add(holder)
  holder.add(item.group)
  const dep = item.depth ?? item.w
  let zi = 0
  let zp = 0
  let person = null
  if (pair) {
    zi = -dep * 0.45
    zp = zi + dep + 0.3
    person = makePerson(pm)
    person.group.position.z = zp
    group.add(person.group)
  }
  holder.position.z = zi
  const foot = Math.max(item.w, dep - zi, pair ? zp + 0.15 : 0)
  return {
    kind: 'pair',
    slot,
    item,
    person,
    group,
    holder,
    zPerson: zp,
    spinGroup: item.spin && (!pair || item.kind === 'vase') ? item.group : null,
    h: Math.max(item.h, person ? person.h : 0),
    itemH: item.h,
    w: Math.max(item.w, person ? person.w : 0),
    foot,
    mats: [...item.mats, ...(person ? person.mats : [])],
    setLevel(k) {
      if (person) person.setLevel(k)
    },
    setClip(planes) {
      item.setClip(planes)
      if (person) person.setClip(planes)
    },
    showItem(v) {
      item.group.visible = v
    },
    showPerson(v) {
      if (person) person.group.visible = v
    }
  }
}

// ── 人：抠好的全身像立牌 ─────────────────────────────────────────────

/** 抠好的人：画布按「人占画面高 97%、脚在最底下」算，画布高 = 身高 / 0.97 */
export function makePerson(m, height = PERSON_H) {
  const aspect = m && m.aspect > 0 ? m.aspect : 0.5625
  const ph = height / 0.97
  const w = ph * aspect
  const geo = new THREE.PlaneGeometry(w, ph)
  geo.translate(0, ph / 2, 0)
  const mat = new THREE.MeshBasicMaterial({ map: m ? m.tex : null, transparent: true, alphaTest: 0.03, side: THREE.DoubleSide, toneMapped: false })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.castShadow = true
  mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: m ? m.tex : null, alphaTest: 0.5 })
  mesh.renderOrder = 3
  // 标记：这是一张立牌（穿模自检按贴图不透明处算，不当实体）；box = 人实际占的那一块（量占地用，透明的边不算）
  mesh.userData.pcSheet = true
  const box = opaqueBox(m, w, ph)
  mesh.userData.box = box
  const group = new THREE.Group()
  group.add(mesh)
  return {
    kind: 'person',
    group,
    mesh,
    mats: [mat],
    h: height,
    w: Math.min(Math.max(-box.x0, box.x1), 0.45),
    foot: 0.4,
    spinGroup: null,
    spin: false,
    setLevel(k) {
      mat.color.setScalar(K.clamp(k, 0, 1))
    },
    setClip(planes) {
      mat.clippingPlanes = planes
      mat.needsUpdate = true
    },
    setOpacity(a) {
      mat.opacity = a
    }
  }
}

/**
 * 抠像里人实际占的矩形（立牌局部坐标：x ∈ ±w/2，y ∈ 0..ph）：按透明通道找不透明的边界。
 * 视频（人会动）/ 读不了像素（跨域）就用整张立牌。
 */
function opaqueBox(m, w, ph) {
  const full = { x0: -w / 2, x1: w / 2, y0: 0, y1: ph }
  const img = m && m.kind !== 'video' ? m.still || (m.tex && m.tex.image) : null
  if (!img) return full
  try {
    const W = 72
    const H = Math.max(8, Math.round(W * (ph / w)))
    const c = K.mkCanvas(W, H)
    const g = c.getContext('2d', { willReadFrequently: true })
    g.drawImage(img, 0, 0, W, H)
    const d = g.getImageData(0, 0, W, H).data
    let x0 = W
    let x1 = -1
    let y0 = H
    let y1 = -1
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        if (d[(y * W + x) * 4 + 3] < 26) continue
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
    }
    if (x1 < 0) return full
    return { x0: -w / 2 + (x0 / W) * w, x1: -w / 2 + ((x1 + 1) / W) * w, y0: ph * (1 - (y1 + 1) / H), y1: ph * (1 - y0 / H) }
  } catch {
    return full
  }
}

/**
 * 量一个出场（makePair / makePerson 的返回）实际占多大：按网格顶点算，原点 = 台面中心。
 * 会自己转的那一层（spinGroup）按转一整圈扫过的范围算；人像立牌只算不透明的那一块。
 * drop = 翻板的转轴在台面下多深：reach = 离转轴中心最远的那个点 —— 圆台翻过去时这一对扫过的是半径 reach 的球，
 * 洞（和圆台）的半径不小于 reach 才不会扫进地里。
 * 返回 { foot 水平最远, reach, zMin, zMax（前后）, xMax（左右）, top 最高 }。
 */
export function measureProp(prop, drop = 0) {
  const g = prop.group
  g.updateMatrixWorld(true)
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert()
  const sg = prop.spinGroup || null
  const sgInv = sg ? new THREE.Matrix4().copy(sg.matrixWorld).invert() : null
  const axis = new THREE.Vector3()
  if (sg) axis.setFromMatrixPosition(sg.matrixWorld).applyMatrix4(inv)
  const ra = Math.hypot(axis.x, axis.z)
  const out = { foot: 0, reach: 0, zMin: Infinity, zMax: -Infinity, xMax: 0, top: 0 }
  const m = new THREE.Matrix4()
  const v = new THREE.Vector3()
  const under = (o) => {
    for (let n = o; n; n = n.parent) if (n === sg) return true
    return false
  }
  g.traverse((o) => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return
    const spin = Boolean(sg) && under(o)
    m.copy(spin ? sgInv : inv).multiply(o.matrixWorld)
    const pts = []
    const b = o.userData.box
    if (o.userData.pcSheet && b) for (const [x, y] of [[b.x0, b.y0], [b.x1, b.y0], [b.x0, b.y1], [b.x1, b.y1]]) pts.push([x, y, 0])
    else {
      const pos = o.geometry.attributes.position
      const step = Math.max(1, Math.floor(pos.count / 20000))
      for (let i = 0; i < pos.count; i += step) pts.push([pos.getX(i), pos.getY(i), pos.getZ(i)])
    }
    for (const p of pts) {
      v.set(p[0], p[1], p[2]).applyMatrix4(m)
      let rh
      let y
      if (spin) {
        // 绕自己的轴转一圈：水平最远 = 轴离台心 + 离轴的距离
        const rho = Math.hypot(v.x, v.z)
        rh = ra + rho
        y = axis.y + v.y
        out.zMin = Math.min(out.zMin, axis.z - rho)
        out.zMax = Math.max(out.zMax, axis.z + rho)
        out.xMax = Math.max(out.xMax, Math.abs(axis.x) + rho)
      } else {
        rh = Math.hypot(v.x, v.z)
        y = v.y
        out.zMin = Math.min(out.zMin, v.z)
        out.zMax = Math.max(out.zMax, v.z)
        out.xMax = Math.max(out.xMax, Math.abs(v.x))
      }
      out.foot = Math.max(out.foot, rh)
      out.top = Math.max(out.top, y)
      out.reach = Math.max(out.reach, Math.hypot(rh, y + drop))
    }
  })
  if (!Number.isFinite(out.zMin)) Object.assign(out, { zMin: 0, zMax: 0 })
  return out
}

// ── 碎瓷片：把瓶子的旋转体网格按 Voronoi 切成一块块 ─────────────────────

/**
 * o（都按米、在瓶子所在的那一层 holder 里量，瓶子的轴在原点）：
 *   rIn / rOut  碎片落地离瓶轴多近 / 多远（别落到下一件瓶子脚下、别飞出画面 / 飞到镜头上）
 *   keep        [{ x0, x1, z0, z1 }] 不许落的地方（人站的那一条：碎片躺在立牌上会像插进腿里）
 *   circles     [{ x, z, r }] 不许落的圆（下一件瓶子的底）
 *   zMin        最靠后落到哪（后墙的圆弧前面）
 */
export function makeShards(vase, seed, count = 84, o = {}) {
  const geo = vase.geo
  const pos = geo.attributes.position
  const nor = geo.attributes.normal
  const uvA = geo.attributes.uv
  const index = geo.index
  const r = K.rng(seed + 501)
  const seeds = []
  for (let i = 0; i < count; i += 1) seeds.push([r(), Math.pow(r(), 0.9) * VS])
  const tri = index.count / 3
  const buckets = new Map()
  const a = new THREE.Vector3()
  for (let t = 0; t < tri; t += 1) {
    const i0 = index.getX(t * 3)
    const i1 = index.getX(t * 3 + 1)
    const i2 = index.getX(t * 3 + 2)
    const u = (uvA.getX(i0) + uvA.getX(i1) + uvA.getX(i2)) / 3
    const v = (uvA.getY(i0) + uvA.getY(i1) + uvA.getY(i2)) / 3
    let best = 0
    let bd = 9
    for (let s = 0; s < seeds.length; s += 1) {
      let du = Math.abs(u - seeds[s][0])
      du = Math.min(du, 1 - du) * 2.2
      const dv = v - seeds[s][1]
      const d = du * du + dv * dv
      if (d < bd) {
        bd = d
        best = s
      }
    }
    if (!buckets.has(best)) buckets.set(best, [])
    buckets.get(best).push(i0, i1, i2)
  }
  const mat = vase.mat.clone()
  mat.side = THREE.DoubleSide
  mat.transparent = true
  const pieces = []
  for (const [, ids] of buckets) {
    const c = new THREE.Vector3()
    for (const i of ids) c.add(a.fromBufferAttribute(pos, i))
    c.multiplyScalar(1 / ids.length)
    const P = []
    const N = []
    const U = []
    for (const i of ids) {
      P.push(pos.getX(i) - c.x, pos.getY(i) - c.y, pos.getZ(i) - c.z)
      N.push(nor.getX(i), nor.getY(i), nor.getZ(i))
      U.push(uvA.getX(i), uvA.getY(i))
    }
    const g2 = new THREE.BufferGeometry()
    g2.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
    g2.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3))
    g2.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2))
    const mesh = new THREE.Mesh(g2, mat)
    mesh.castShadow = true
    mesh.userData.pcShard = true
    const out = new THREE.Vector3(c.x, 0, c.z)
    if (out.lengthSq() < 1e-6) out.set(0, 0, 1)
    out.normalize()
    const speed = 0.55 + r() * 0.95
    const front = c.z > 0 ? 1.2 : 0.85
    let rho = 0
    for (let i = 0; i < P.length; i += 3) rho = Math.max(rho, Math.hypot(P[i], P[i + 1], P[i + 2]))
    // 落地后平躺：碎片的平均法线转到朝上（一半凸面朝上、一半凹面朝上），再随便转个方向
    const nAvg = new THREE.Vector3()
    for (let i = 0; i < N.length; i += 3) {
      nAvg.x += N[i]
      nAvg.y += N[i + 1]
      nAvg.z += N[i + 2]
    }
    if (nAvg.lengthSq() < 1e-8) nAvg.set(0, 0, 1)
    nAvg.normalize()
    if (r() < 0.5) nAvg.negate()
    const qRest = new THREE.Quaternion().setFromUnitVectors(nAvg, new THREE.Vector3(0, 1, 0))
    qRest.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * TAU))
    pieces.push({
      mesh,
      P: new Float32Array(P),
      rho,
      qRest,
      c0: c.clone(),
      v: new THREE.Vector3(out.x * speed * front, 0.6 + r() * 1.9 * (c.y / vase.h + 0.3), out.z * speed * front + 0.12),
      vh: new THREE.Vector2(),
      axis: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(),
      spin: (4 + r() * 10) * (r() < 0.5 ? -1 : 1),
      rest: r() * TAU
    })
  }
  const group = new THREE.Group()
  for (const p of pieces) group.add(p.mesh)
  // 碎片在瓶子网格自己的坐标里算：跟着网格一样放大（落地高度 0 还是地面）
  const s = vase.meshScale || 1
  group.scale.setScalar(s)
  const G = 7.5
  const q = new THREE.Quaternion()
  const tv = new THREE.Vector3()
  /** 转成这个姿态以后，碎片最低的点比中心低多少（网格单位，正数） */
  const sink = (p, quat) => {
    let lo = 0
    const P = p.P
    for (let i = 0; i < P.length; i += 3) {
      tv.set(P[i], P[i + 1], P[i + 2]).applyQuaternion(quat)
      if (tv.y < lo) lo = tv.y
    }
    return -lo
  }
  for (const p of pieces) {
    const y0 = p.c0.y
    p.tl = (p.v.y + Math.sqrt(p.v.y * p.v.y + 2 * G * Math.max(0, y0 - 0.02))) / G
    p.tEnd = p.tl + 0.22
  }
  // 落点：按瓶子转到哪个角度（yaw）算，落在 holder 坐标（米）里的规定范围内；同一个 yaw 只算一次
  const rIn = o.rIn ?? (vase.w || 0.4) + 0.1
  const rOut = o.rOut ?? 2.6
  const keep = o.keep || []
  const circles = o.circles || []
  const zMin = o.zMin ?? -Infinity
  let aimed = null
  function aim(yaw) {
    if (aimed === yaw) return
    aimed = yaw
    const cs = Math.cos(yaw)
    const sn = Math.sin(yaw)
    // group 坐标 → holder 坐标：先放大 s 再绕 y 转 yaw
    const toH = (x, z) => [s * (x * cs + z * sn), s * (-x * sn + z * cs)]
    const toG = (x, z) => [(x * cs - z * sn) / s, (x * sn + z * cs) / s]
    for (const p of pieces) {
      const pad = p.rho * s + 0.02
      const ok = (x, z) => {
        const d = Math.hypot(x, z)
        if (d < rIn + pad || d > rOut - pad) return false
        if (z < zMin + pad) return false
        for (const k of keep) if (x > k.x0 - pad && x < k.x1 + pad && z > k.z0 - pad && z < k.z1 + pad) return false
        for (const c of circles) if (Math.hypot(x - c.x, z - c.z) < c.r + pad) return false
        return true
      }
      const [lx, lz] = toH(p.c0.x + p.v.x * p.tEnd, p.c0.z + p.v.z * p.tEnd)
      const th0 = Math.atan2(lx, lz)
      const d0 = K.clamp(Math.hypot(lx, lz), rIn + pad + 0.01, rOut - pad - 0.01)
      let best = null
      // 先保持方向只改远近，不行再一点点转方向（转满一圈）
      outer: for (let a = 0; a <= 50; a += 1) {
        const th = th0 + (a % 2 ? 1 : -1) * Math.ceil(a / 2) * 0.13
        for (const f of [0, 0.25, -0.25, 0.5, -0.5, 0.8, -0.8, 1.2, -1.2]) {
          const d = K.clamp(d0 + f * (rOut - rIn) * 0.5, rIn + pad + 0.01, rOut - pad - 0.01)
          const x = Math.sin(th) * d
          const z = Math.cos(th) * d
          if (ok(x, z)) {
            best = [x, z]
            break outer
          }
        }
      }
      // 实在没地方落（四周全被别的东西占了）：这一片不出现
      p.mesh.visible = Boolean(best)
      if (!best) best = [Math.sin(th0) * d0, Math.cos(th0) * d0]
      const [gx, gz] = toG(best[0], best[1])
      p.vh.set((gx - p.c0.x) / p.tEnd, (gz - p.c0.z) / p.tEnd)
    }
  }
  return {
    group,
    mat,
    pieces,
    /** τ = 碎开以后过了几秒（< 0 = 还完整）；碎片抛出去、落地滑一下停住。yaw = 碎的那一下瓶子转到的角度（group.rotation.y） */
    set(tau, opacity = 1, yaw = 0) {
      mat.opacity = opacity
      aim(yaw)
      group.rotation.y = yaw
      for (const p of pieces) {
        const T = Math.max(0, tau)
        const tl = p.tl
        let y
        let hT
        if (T < tl) {
          y = p.c0.y + p.v.y * T - 0.5 * G * T * T
          hT = T
        } else {
          y = 0.05 * Math.abs(Math.sin((T - tl) * 10)) * Math.exp(-(T - tl) * 9)
          // 落地后滑一下停住：hT 从 tl 平滑走到 tEnd（落点正好是 aim 算好的那个点）
          hT = tl + 0.22 * (1 - Math.exp(-(T - tl) / 0.22))
        }
        q.setFromAxisAngle(p.axis, p.spin * Math.min(T, tl))
        // 落地以后 0.2 秒里翻平、躺在地上
        if (T > tl) q.slerp(p.qRest, K.smooth(K.clamp((T - tl) / 0.2, 0, 1)))
        // 碎片最低的那个角不能低于地面
        if (T > 0) y = Math.max(y, sink(p, q) + 0.002 / s)
        p.mesh.position.set(p.c0.x + p.vh.x * hT, y, p.c0.z + p.vh.y * hT)
        p.mesh.quaternion.copy(q)
      }
    }
  }
}

// ── 烟团 / 金光 / 光环 ───────────────────────────────────────────────

let smokeTex = null
export function smokeTexture() {
  if (smokeTex) return smokeTex
  const S = 256
  const c = noiseCanvas(S, S, 5, 5, 4, 1234, (v, u, w, o) => {
    const d = Math.hypot(u - 0.5, w - 0.5) * 2
    const fall = K.clamp(1 - d, 0, 1)
    const a = Math.pow(fall, 1.6) * K.clamp(0.35 + v * 1.1, 0, 1)
    o[0] = 255
    o[1] = 255
    o[2] = 255
    o[3] = 255 * a
  })
  smokeTex = K.canvasTex(c, { mip: false })
  return smokeTex
}
let starTex = null
export function starTexture() {
  if (starTex) return starTex
  const S = 128
  const c = K.mkCanvas(S, S)
  const g = c.getContext('2d')
  const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2)
  gr.addColorStop(0, 'rgba(255,255,255,1)')
  gr.addColorStop(0.08, 'rgba(255,240,200,0.55)')
  gr.addColorStop(0.3, 'rgba(255,220,150,0.08)')
  gr.addColorStop(1, 'rgba(255,220,150,0)')
  g.fillStyle = gr
  g.fillRect(0, 0, S, S)
  g.globalCompositeOperation = 'lighter'
  for (const a of [0, Math.PI / 2]) {
    g.save()
    g.translate(S / 2, S / 2)
    g.rotate(a)
    const lg = g.createLinearGradient(-S / 2, 0, S / 2, 0)
    lg.addColorStop(0, 'rgba(255,240,210,0)')
    lg.addColorStop(0.5, 'rgba(255,250,235,1)')
    lg.addColorStop(1, 'rgba(255,240,210,0)')
    g.fillStyle = lg
    g.fillRect(-S / 2, -2.5, S, 5)
    g.restore()
  }
  starTex = K.canvasTex(c, { mip: false })
  return starTex
}

// ── 摄影棚反射环境（金属、釉面里倒映的柔光箱）─────────────────────────

export function studioEnv(renderer, tone = '#55524e', gain = 1, targets) {
  const s = new THREE.Scene()
  const c = K.mkCanvas(64, 256)
  const g = c.getContext('2d')
  const gr = g.createLinearGradient(0, 0, 0, 256)
  const base = new THREE.Color(tone)
  const top = base.clone().lerp(new THREE.Color('#ffffff'), 0.35)
  const bot = base.clone().multiplyScalar(0.35)
  gr.addColorStop(0, `#${top.getHexString()}`)
  gr.addColorStop(0.55, `#${base.getHexString()}`)
  gr.addColorStop(1, `#${bot.getHexString()}`)
  g.fillStyle = gr
  g.fillRect(0, 0, 64, 256)
  const roomTex = new THREE.CanvasTexture(c)
  roomTex.colorSpace = THREE.SRGBColorSpace
  s.add(new THREE.Mesh(new THREE.SphereGeometry(30, 32, 16), new THREE.MeshBasicMaterial({ map: roomTex, side: THREE.BackSide })))
  const box = (w, h, x, y, z, k0, look = [0, 0, 0]) => {
    const k = k0 * gain
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k), side: THREE.DoubleSide }))
    m.position.set(x, y, z)
    m.lookAt(look[0], look[1], look[2])
    s.add(m)
  }
  box(12, 7, 0, 12, 1, 2.6) // 顶上的大柔光箱
  box(3.5, 10, -11, 4, 5, 3.2) // 左前主光
  box(2.2, 11, 12, 4, -3, 2.4) // 右后条灯
  box(10, 3.5, 0, 2.5, 13, 1.1) // 正面补光
  box(7, 2.2, 0, 5, -13, 1.6) // 后面轮廓光
  const pm = new THREE.PMREMGenerator(renderer)
  try {
    const target = pm.fromScene(s, 0.02)
    targets?.push(target)
    return target.texture
  } finally {
    pm.dispose()
    roomTex.dispose()
    for (const mesh of s.children) {
      mesh.material.dispose()
      mesh.geometry.dispose()
    }
  }
}

// ── 贴图：台面 / 屏风 / 元素牌 / 标签 ─────────────────────────────────

const discTexCache = new Map()
/** 圆台台面：底色 + 一圈圈车削细纹 + 靠边一圈描线（hazard = 黄黑警示条） */
export function discTexture(disc, line, hazard = false) {
  const key = `${disc}|${line}|${hazard ? 1 : 0}`
  if (discTexCache.has(key)) return discTexCache.get(key)
  const S = 1024
  const c = K.mkCanvas(S, S)
  const g = K.ctx2d(c)
  const C = S / 2
  g.fillStyle = disc
  g.fillRect(0, 0, S, S)
  const base = new THREE.Color(disc)
  const lum = base.r * 0.3 + base.g * 0.59 + base.b * 0.11
  for (let r = 6; r < C; r += 5) {
    g.beginPath()
    g.arc(C, C, r, 0, TAU)
    g.strokeStyle = (r / 5) % 2 ? `rgba(255,255,255,${lum < 0.3 ? 0.035 : 0.05})` : 'rgba(0,0,0,0.04)'
    g.lineWidth = 2
    g.stroke()
  }
  if (hazard) {
    g.save()
    g.beginPath()
    g.arc(C, C, C * 0.97, 0, TAU)
    g.arc(C, C, C * 0.8, 0, TAU, true)
    g.clip()
    g.fillStyle = '#f2c230'
    g.fillRect(0, 0, S, S)
    g.fillStyle = '#151515'
    for (let k = 0; k < 36; k += 1) {
      const a0 = (k / 36) * TAU
      g.beginPath()
      g.moveTo(C + Math.cos(a0) * C * 0.8, C + Math.sin(a0) * C * 0.8)
      g.lineTo(C + Math.cos(a0 + 0.05) * C, C + Math.sin(a0 + 0.05) * C)
      g.lineTo(C + Math.cos(a0 + 0.13) * C, C + Math.sin(a0 + 0.13) * C)
      g.lineTo(C + Math.cos(a0 + 0.08) * C * 0.8, C + Math.sin(a0 + 0.08) * C * 0.8)
      g.fill()
    }
    g.restore()
  } else {
    g.beginPath()
    g.arc(C, C, C * 0.9, 0, TAU)
    g.strokeStyle = line
    g.lineWidth = S * 0.009
    g.stroke()
    g.beginPath()
    g.arc(C, C, C * 0.87, 0, TAU)
    g.lineWidth = S * 0.003
    g.stroke()
  }
  // 最外一圈稍暗（和地面之间那条缝旁边）
  g.beginPath()
  g.arc(C, C, C * 0.995, 0, TAU)
  g.strokeStyle = 'rgba(0,0,0,0.35)'
  g.lineWidth = S * 0.008
  g.stroke()
  const tex = K.canvasTex(c)
  discTexCache.set(key, tex)
  return tex
}

/** 屏风面板：红木框 + 米色绢面上一幅缠枝（颜色跟着那件东西的台面色） */
const screenCache = new Map()
export function screenTexture(disc, line) {
  const key = `${disc}|${line}`
  if (screenCache.has(key)) return screenCache.get(key)
  const W = 1024
  const H = 1280
  const c = K.mkCanvas(W, H)
  const g = K.ctx2d(c)
  g.fillStyle = '#4a2518'
  g.fillRect(0, 0, W, H)
  g.fillStyle = '#efe6d3'
  g.fillRect(W * 0.06, H * 0.05, W * 0.88, H * 0.9)
  g.strokeStyle = disc
  g.lineWidth = 10
  g.strokeRect(W * 0.1, H * 0.085, W * 0.8, H * 0.83)
  g.lineWidth = 3
  g.strokeRect(W * 0.125, H * 0.105, W * 0.75, H * 0.79)
  // 竖条格扇（四扇）
  for (let k = 1; k < 4; k += 1) {
    g.fillStyle = '#4a2518'
    g.fillRect(W * 0.06 + (W * 0.88 * k) / 4 - 6, H * 0.05, 12, H * 0.9)
  }
  g.save()
  g.beginPath()
  g.rect(W * 0.14, H * 0.12, W * 0.72, H * 0.76)
  g.clip()
  const col = disc
  const wash = rgba(disc, 0.35)
  g.strokeStyle = col
  g.lineWidth = 6
  for (let row = 0; row < 3; row += 1) {
    const yc = H * (0.25 + row * 0.25)
    g.beginPath()
    for (let x = 0; x <= W; x += 6) {
      const yy = yc + 40 * Math.sin((x / W) * TAU * 2 + row)
      if (x) g.lineTo(x, yy)
      else g.moveTo(x, yy)
    }
    g.stroke()
    for (let k = 0; k < 4; k += 1) lotus(g, W * (0.125 + k * 0.25), yc - 6, 52, col, wash, 3)
  }
  g.restore()
  const tex = K.canvasTex(c)
  screenCache.set(key, tex)
  return tex
}

/** 元素周期表牌子 */
export function tileTexture(slot) {
  const W = 720
  const H = 880
  const c = K.mkCanvas(W, H)
  const g = K.ctx2d(c)
  const toxic = Boolean(slot.toxic)
  g.fillStyle = '#f4f1ea'
  g.fillRect(0, 0, W, H)
  g.fillStyle = slot.disc
  g.fillRect(0, 0, W, H * 0.06)
  g.lineWidth = toxic ? 26 : 10
  g.strokeStyle = toxic ? '#c8161d' : slot.disc
  g.strokeRect(g.lineWidth / 2, g.lineWidth / 2, W - g.lineWidth, H - g.lineWidth)
  g.fillStyle = '#222'
  g.textBaseline = 'middle'
  g.textAlign = 'left'
  g.font = K.fontCss('mono', 72)
  if (slot.number) g.fillText(String(slot.number), W * 0.09, H * 0.15)
  g.textAlign = 'center'
  g.fillStyle = slot.disc
  K.fitFont(g, slot.symbol || slot.short, 'plate', W * 0.82, 280, 90)
  g.fillText(slot.symbol || slot.short, W / 2, H * 0.43)
  g.fillStyle = '#222'
  g.font = K.fontCss('serif', 110)
  g.fillText(slot.short, W / 2, H * 0.68)
  if (toxic) {
    g.fillStyle = '#c8161d'
    g.fillRect(W * 0.08, H * 0.79, W * 0.84, H * 0.14)
    skull(g, W * 0.24, H * 0.86, 80, '#ffffff', '#c8161d')
    g.fillStyle = '#fff'
    g.font = K.fontCss('bold', 68)
    g.fillText('有毒', W * 0.6, H * 0.862)
  } else {
    g.font = K.fontCss('sans', 46, 500)
    g.fillStyle = '#555'
    g.fillText(slot.sub, W / 2, H * 0.86)
  }
  return K.canvasTex(c)
}

/** 名字标签（屏幕上的一张卡）：全名 + 第二行；有毒的加红色警示条 */
export function captionCanvas(slot, portrait, light = false) {
  const W = 1100
  const toxic = slot.kind === 'item' && slot.toxic
  const H = toxic ? 330 : 210
  const c = K.mkCanvas(W, H)
  const g = K.ctx2d(c)
  const name = slot.kind === 'item' ? slot.name : ''
  const sub = slot.kind === 'item' ? slot.sub : ''
  const align = portrait ? 'center' : 'left'
  const x0 = portrait ? W / 2 : 40
  // 浅色摄影棚（light）上用深色字 + 浅色晕，深色摄影棚上用白字 + 深色晕
  g.shadowColor = light ? 'rgba(255,255,255,0.7)' : 'rgba(0,0,0,0.55)'
  g.shadowBlur = 16
  g.fillStyle = light ? slot.disc || '#2a2622' : slot.line || '#ffffff'
  if (!portrait) g.fillRect(8, 22, 10, 150)
  g.textAlign = align
  g.textBaseline = 'middle'
  g.fillStyle = light ? '#26221e' : '#fbf7ef'
  K.fitFont(g, name, 'serif', W - 80, 76, 40)
  g.fillText(name, x0, 66)
  g.font = K.fontCss('sans', 40, 500)
  g.fillStyle = light ? 'rgba(38,34,30,0.78)' : 'rgba(251,247,239,0.86)'
  g.fillText(sub, x0, 140)
  if (toxic) {
    g.shadowBlur = 0
    const bw = W - 40
    const bx = portrait ? 20 : 30
    g.fillStyle = '#c8161d'
    g.fillRect(bx, 190, bw, 110)
    g.fillStyle = '#f2c230'
    g.fillRect(bx, 190, 110, 110)
    skull(g, bx + 55, 245, 70, '#151515', '#f2c230')
    g.fillStyle = '#ffffff'
    g.textAlign = 'left'
    K.fitFont(g, slot.toxic, 'bold', bw - 150, 44, 26)
    g.fillText(slot.toxic, bx + 135, 246)
  }
  return c
}
