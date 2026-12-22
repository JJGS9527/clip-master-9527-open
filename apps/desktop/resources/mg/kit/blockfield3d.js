/**
 * MGKit.blockfield3d —— 方块平面（three.js，ES 模块）：一整片方块铺成的平面，方块升高 / 降低拼出图形（脸、人、表情、符号…），
 * 方块顶面印着字幕，一条连续的镜头在上面俯拍、贴地滑行、升镜、拉远。三维动效 风格2「方块心事」（编排工具）生成的场景就是它。
 *
 *   <canvas id="gl"></canvas><div id="ui"></div>
 *   <script type="module">
 *     import { createBlockField } from 'kb-mg://lib/mg/kit/blockfield3d.js'
 *     await createBlockField({ canvas: '#gl', ui: '#ui', shots: MG.params.shots, moods: MG.params.moods, grid: MG.params.grid })
 *   </script>
 *
 * 镜头（shots，按时间先后；at 秒，下一个镜头的 at 就是这个镜头的结尾）：
 *   { at, shapes: [{ ops, soft, focus, drips, at: 0..1（镜头里第几成时开始变）, motion, dur, spread }],
 *     idle, cam, focus: [x, y], mood, cut, text: '第一行/第二行', textPos: [x, y], textSize, textAt, textDur, textFont }
 * 图形 ops 的格式、运动 / 停留 / 运镜 / 色调的清单都在 src/shared/blockfieldParts.ts（工具把图形 id 解析成 ops 传进来）。
 * 设计坐标：宽 160、高 90，y 往下 = 离镜头近（俯拍时字是正的）。
 */
import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'

const DW = 160
const DH = 90
const DEG = Math.PI / 180
/** 方块升到最高 / 沉到最低多少（方块边长 = 1） */
const RISE = 7
const SINK = 3
/** 方块往下埋多深（贴地看时看不见底） */
const BASE = 6
const SS = 3

const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const c01 = (v) => clamp(v, 0, 1)
const lerp = (a, b, t) => a + (b - a) * t
const smooth = (a, b, x) => {
  const t = c01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
const hash = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}
const EASE = {
  linear: (x) => x,
  sine: (x) => 0.5 - 0.5 * Math.cos(Math.PI * x),
  cubicOut: (x) => 1 - Math.pow(1 - x, 3),
  cubicInOut: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
  backOut: (x) => {
    const s = 1.4
    const t = x - 1
    return 1 + (s + 1) * t * t * t + s * t * t
  },
  bounceOut: (x) => {
    const n = 7.5625
    const d = 2.75
    if (x < 1 / d) return n * x * x
    if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75
    if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375
    return n * (x -= 2.625 / d) * x + 0.984375
  },
  step: (x) => (x > 0 ? 1 : 0)
}

// ── 运动：每块方块从什么时候开始变（delay）、怎么变（ease） ─────────────────
// ctx = { cx, cy, C, R, fx, fy, maxD, i, to }
export const MOTIONS = {
  ripple: { ease: 'backOut', dur: 1.5, spread: 1.6, delay: (c) => Math.hypot(c.cx - c.fx, c.cy - c.fy) / c.maxD },
  wave: { ease: 'sine', dur: 1.4, spread: 1.6, delay: (c) => c.cx / (c.C - 1) },
  scan: { ease: 'cubicOut', dur: 1.0, spread: 1.8, delay: (c) => c.cy / (c.R - 1), scanGlow: true },
  random: { ease: 'cubicOut', dur: 1.2, spread: 1.8, delay: (c) => hash(c.i * 1.37 + 0.11) },
  spiral: { ease: 'cubicInOut', dur: 1.4, spread: 1.8, delay: (c) => ((Math.atan2(c.cy - c.fy, c.cx - c.fx) / (2 * Math.PI) + 0.5 + (Math.hypot(c.cx - c.fx, c.cy - c.fy) / c.maxD) * 1.5) % 1) },
  rise: { ease: 'cubicInOut', dur: 2.4, spread: 0.25, delay: (c) => hash(c.i * 0.71 + 3.3) },
  collapse: { ease: 'cubicInOut', dur: 2.0, spread: 0.6, delay: (c) => hash(c.i * 0.53 + 1.9), twoPhase: true },
  bloom: { ease: 'backOut', dur: 1.5, spread: 1.6, delay: (c) => 1 - c01(Math.abs(c.to) * 1.25) },
  drop: { ease: 'bounceOut', dur: 1.1, spread: 1.5, delay: (c) => hash(c.i * 2.17 + 0.7) },
  pixel: { ease: 'step', dur: 0.05, spread: 1.4, delay: (c) => hash(c.i * 3.11 + 5.1) }
}
export const IDLES = ['still', 'breathe', 'float', 'heartbeat', 'rain', 'drip', 'shimmer', 'tide', 'fade']
export const CAMERAS = ['top', 'tilt', 'low', 'crane', 'pullout', 'pushin', 'orbit', 'macro', 'dutch', 'drift']

// ── 图形：绘制指令 → 高度图 / 强调图 ─────────────────────────────────────

const FONTS = {
  serif: '"Noto Serif SC","Source Han Serif SC","Songti SC",serif',
  sans: '"Noto Sans SC","Source Han Sans SC","Microsoft YaHei",sans-serif',
  hand: '"LXGW WenKai","Ma Shan Zheng","Noto Serif SC",serif'
}
const gray = (z) => {
  const v = Math.round(128 + 127 * clamp(z, -1, 1))
  return `rgb(${v},${v},${v})`
}
const aGray = (a) => {
  const v = Math.round(255 * c01(a))
  return `rgb(${v},${v},${v})`
}

function heartPath(x, y, s) {
  const p = new Path2D()
  p.moveTo(x, y + s * 0.95)
  p.bezierCurveTo(x - s * 1.25, y + s * 0.15, x - s * 1.05, y - s * 0.95, x, y - s * 0.4)
  p.bezierCurveTo(x + s * 1.05, y - s * 0.95, x + s * 1.25, y + s * 0.15, x, y + s * 0.95)
  p.closePath()
  return p
}

function valueNoise(seed) {
  const h = (ix, iy) => hash(ix * 157.31 + iy * 311.7 + seed * 17.13)
  return (x, y) => {
    const ix = Math.floor(x)
    const iy = Math.floor(y)
    const fx = x - ix
    const fy = y - iy
    const ux = fx * fx * (3 - 2 * fx)
    const uy = fy * fy * (3 - 2 * fy)
    return lerp(lerp(h(ix, iy), h(ix + 1, iy), ux), lerp(h(ix, iy + 1), h(ix + 1, iy + 1), ux), uy) * 2 - 1
  }
}

/** 一条指令画到 g 上：fill = 颜色（高度图用 gray(z)，强调图用 aGray(a)） */
function drawOp(g, op, fill, k) {
  g.save()
  g.fillStyle = fill
  g.strokeStyle = fill
  g.lineCap = 'round'
  g.lineJoin = 'round'
  if (op.blur) g.filter = `blur(${(op.blur * k).toFixed(2)}px)`
  switch (op.o) {
    case 'circle':
      g.beginPath()
      g.arc(op.x, op.y, Math.max(0.01, op.r), 0, Math.PI * 2)
      g.fill()
      break
    case 'ellipse':
      g.beginPath()
      g.ellipse(op.x, op.y, Math.max(0.01, op.rx), Math.max(0.01, op.ry), (op.rot || 0) * DEG, 0, Math.PI * 2)
      g.fill()
      break
    case 'ring':
      g.beginPath()
      g.lineWidth = op.w
      g.arc(op.x, op.y, op.r, 0, Math.PI * 2)
      g.stroke()
      break
    case 'rect': {
      const [w, h] = op.wh
      g.translate(op.x, op.y)
      if (op.rot) g.rotate(op.rot * DEG)
      g.beginPath()
      if (op.r) g.roundRect(-w / 2, -h / 2, w, h, Math.min(op.r, w / 2, h / 2))
      else g.rect(-w / 2, -h / 2, w, h)
      g.fill()
      break
    }
    case 'line':
    case 'poly': {
      g.beginPath()
      op.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
      if (op.o === 'poly' || op.close) g.closePath()
      if (op.o === 'poly') g.fill()
      else {
        g.lineWidth = op.w
        g.stroke()
      }
      break
    }
    case 'arc':
      g.beginPath()
      g.lineWidth = op.w
      g.arc(op.x, op.y, op.r, op.a0 * DEG, op.a1 * DEG)
      g.stroke()
      break
    case 'path': {
      let d = op.d
      const m = /^@([-\d.]+),([-\d.]+),([-\d.]+)\|(.*)$/s.exec(d)
      if (m) {
        g.translate(parseFloat(m[2]), parseFloat(m[3]))
        g.scale(parseFloat(m[1]), parseFloat(m[1]))
        d = m[4]
      }
      const p = new Path2D(d)
      if (op.w) {
        g.lineWidth = op.w / (m ? parseFloat(m[1]) : 1)
        g.stroke(p)
      } else g.fill(p)
      break
    }
    case 'text':
      g.font = `${op.weight || 900} ${op.size}px ${FONTS[op.font || 'sans'] || FONTS.sans}`
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText(op.t, op.x, op.y)
      break
    case 'heart':
      g.fill(heartPath(op.x, op.y, op.s))
      break
    case 'star': {
      const n = op.n || 5
      const r2 = op.r2 || op.r * 0.45
      g.beginPath()
      for (let i = 0; i < n * 2; i++) {
        const a = (op.rot || -90) * DEG + (i * Math.PI) / n
        const r = i % 2 ? r2 : op.r
        const x = op.x + Math.cos(a) * r
        const y = op.y + Math.sin(a) * r
        i ? g.lineTo(x, y) : g.moveTo(x, y)
      }
      g.closePath()
      g.fill()
      break
    }
    default:
      break
  }
  g.restore()
}

/** 把一个图形（ops）画成每块方块的高度 z（-1..1）和强调 a（0..1） */
function rasterShape(shape, C, R) {
  const Wc = C * SS
  const Hc = R * SS
  const kx = Wc / DW
  const ky = Hc / DH
  const mk = () => {
    const cv = document.createElement('canvas')
    cv.width = Wc
    cv.height = Hc
    return cv
  }
  const hz = mk()
  const ha = mk()
  const gz = hz.getContext('2d', { willReadFrequently: true })
  const ga = ha.getContext('2d', { willReadFrequently: true })
  gz.fillStyle = gray(shape.base || 0)
  gz.fillRect(0, 0, Wc, Hc)
  ga.fillStyle = '#000'
  ga.fillRect(0, 0, Wc, Hc)
  for (const op of shape.ops || []) {
    if (op.o === 'noise' || op.o === 'waves') {
      // 整片的：逐像素算，直接覆盖
      const img = gz.getImageData(0, 0, Wc, Hc)
      const n = valueNoise(op.seed || 1)
      const dir = (op.dir || 0) * DEG
      for (let y = 0; y < Hc; y++) {
        for (let x = 0; x < Wc; x++) {
          const dx = x / kx
          const dy = y / ky
          let z
          if (op.o === 'noise') {
            const s = op.scale
            z = (n(dx / s, dy / s) * 0.65 + n((dx / s) * 2.1, (dy / s) * 2.1) * 0.35) * op.amp
          } else z = Math.sin(((dx * Math.cos(dir) + dy * Math.sin(dir)) / op.period) * Math.PI * 2) * op.amp
          const v = Math.round(128 + 127 * clamp(z, -1, 1))
          const j = (y * Wc + x) * 4
          img.data[j] = img.data[j + 1] = img.data[j + 2] = v
        }
      }
      gz.putImageData(img, 0, 0)
      ga.fillStyle = aGray(op.a || 0)
      ga.fillRect(0, 0, Wc, Hc)
      continue
    }
    for (const [g, fill] of [
      [gz, null],
      [ga, aGray(op.a || 0)]
    ]) {
      g.setTransform(kx, 0, 0, ky, 0, 0)
      if (op.o === 'dome') {
        // 圆顶：中心 z，往外按球面落回 0
        const z = op.z ?? 1
        g.save()
        g.translate(op.x, op.y)
        if (op.ry) g.scale(1, op.ry / op.r)
        const gr = g.createRadialGradient(0, 0, 0, 0, 0, op.r)
        const stops = [0, 0.35, 0.6, 0.78, 0.9, 1]
        for (const s of stops) gr.addColorStop(s, fill || gray(z * Math.sqrt(Math.max(0, 1 - s * s))))
        g.fillStyle = gr
        g.beginPath()
        g.arc(0, 0, op.r, 0, Math.PI * 2)
        g.fill()
        g.restore()
      } else drawOp(g, op, fill || gray(op.z ?? 1), Math.min(kx, ky))
      g.setTransform(1, 0, 0, 1, 0, 0)
    }
  }
  // 整体柔化一点边（方块阶梯不那么生硬）
  const soft = shape.soft ?? 0.5
  const blurIn = (cv) => {
    if (soft <= 0) return cv
    const o = mk()
    const g = o.getContext('2d', { willReadFrequently: true })
    g.filter = `blur(${(soft * kx).toFixed(2)}px)`
    g.drawImage(cv, 0, 0)
    return o
  }
  const dz = blurIn(hz).getContext('2d', { willReadFrequently: true }).getImageData(0, 0, Wc, Hc).data
  const da = blurIn(ha).getContext('2d', { willReadFrequently: true }).getImageData(0, 0, Wc, Hc).data
  const z = new Float32Array(C * R)
  const a = new Float32Array(C * R)
  for (let cy = 0; cy < R; cy++) {
    for (let cx = 0; cx < C; cx++) {
      let sz = 0
      let sa = 0
      for (let yy = 0; yy < SS; yy++) {
        for (let xx = 0; xx < SS; xx++) {
          const j = ((cy * SS + yy) * Wc + cx * SS + xx) * 4
          sz += dz[j]
          sa += da[j]
        }
      }
      const n = SS * SS
      z[cy * C + cx] = (sz / n - 128) / 127
      a[cy * C + cx] = sa / n / 255
    }
  }
  return { z, a }
}

// ── 主入口 ─────────────────────────────────────────────────────────────

export async function createBlockField(opts = {}) {
  const { width: W, height: H, duration: D } = MG.config
  const [C, R] = Array.isArray(opts.grid) && opts.grid.length === 2 ? opts.grid.map((v) => clamp(Math.round(v), 16, 220)) : [128, 72]
  const N = C * R
  const moods = new Map((opts.moods || []).map((m) => [m.id, m]))
  const fallbackMood = opts.moods?.[0] || { id: 'night', bg: '#05070c', low: '#1d2432', high: '#a7b2c6', sink: '#0b0e15', accent: '#ffb35c', ink: '#e9eef7', sky: '#8ea2c8', ground: '#0b0d12', key: '#dfe7ff', keyI: 2.2, hemiI: 0.55, fog: 0.005, exposure: 1 }
  const shots = (opts.shots || []).map((s) => ({ ...s })).sort((a, b) => (a.at ?? 0) - (b.at ?? 0))
  shots.forEach((s, i) => (s.end = i + 1 < shots.length ? shots[i + 1].at : D))
  const FLY = opts.fly ?? 1.8

  // 字体先加载好（图形里的字、印在方块上的字）
  MG.delay(
    Promise.all(['900 80px "Noto Sans SC"', '600 80px "Noto Serif SC"', '400 80px "LXGW WenKai"'].map((f) => document.fonts.load(f).catch(() => null))).then(() => document.fonts.ready)
  )
  await document.fonts.ready

  // ── 图形事件：每个镜头里每次变形是一个事件 ──
  const cellOf = (p) => [((p?.[0] ?? 80) / DW) * C - 0.5, ((p?.[1] ?? 45) / DH) * R - 0.5]
  const events = []
  const rasterCache = new Map()
  for (const [si, s] of shots.entries()) {
    const list = Array.isArray(s.shapes) ? s.shapes : []
    for (const sh of list) {
      const key = JSON.stringify([sh.ops, sh.soft, sh.base])
      if (!rasterCache.has(key)) rasterCache.set(key, rasterShape(sh, C, R))
      const { z, a } = rasterCache.get(key)
      const m = MOTIONS[sh.motion] || MOTIONS.ripple
      const dur = sh.dur ?? m.dur
      const spread = sh.spread ?? m.spread
      const [fx, fy] = cellOf(sh.focus || s.focus)
      const maxD = Math.hypot(Math.max(fx, C - fx), Math.max(fy, R - fy)) || 1
      const delay = new Float32Array(N)
      for (let i = 0; i < N; i++) {
        const cx = i % C
        const cy = Math.floor(i / C)
        delay[i] = c01(m.delay({ cx, cy, C, R, fx, fy, maxD, i, to: z[i] })) * spread
      }
      const t0 = s.at + c01(sh.at ?? 0) * Math.max(0.5, s.end - s.at)
      const drips = (sh.drips || []).map(cellOf)
      events.push({ t: t0, dur, spread, ease: EASE[m.ease] || EASE.cubicOut, two: !!m.twoPhase, scanGlow: !!m.scanGlow, z, a, delay, shot: si, drips, focus: [fx, fy] })
    }
  }
  events.sort((a, b) => a.t - b.t)
  const zero = new Float32Array(N)

  // 没写 textPos：自动找放字的地方。硬规则：字的外框（再往外留一两格缝）不能碰到这一镜里**任何一个**图形凸起 / 下沉 / 发光的格子
  // （字印在高低不一的方块上会被前面高的方块挡掉半截，看着像被切了；压在别的图形上也乱）。
  // 在整片平面上按网格搜，空地里挑离图形 / 焦点最近的；放不下就把字缩小再找；实在没空地才退回「压得最少」的位置。
  for (const [si, s] of shots.entries()) {
    if (!s.text || Array.isArray(s.textPos)) continue
    const evs = events.filter((e) => e.shot === si)
    if (!evs.length) continue
    const lines = String(s.text).split(/[\/|\n]/).map((x) => x.trim()).filter(Boolean)
    const size0 = s.textSize || (['low', 'macro'].includes(s.cam) ? 8.2 : 6.4)
    // 这一镜里所有图形占的格子（变到一半的也算：字显出来的时候它们都可能在画面里）
    // 上一镜的图形也算：字显出来时它多半还没塌完（涟漪 / 塌下要两三秒）
    const prevEv = si > 0 ? events.filter((e) => e.shot === si - 1).pop() : null
    // 很浅的起伏（地形 / 波纹纹理，|z| ≤ 0.15）挡不住字，不算占用。
    // 凸起的方块斜着看会挡住它后面（离镜头远、y 更小）的一截：挡多远 = 高度 × 镜头仰角的余切（镜头越平挡得越远），这一截也算占用
    const SHADE = { low: 3, macro: 2.4, dutch: 1.6, crane: 1.5, pushin: 1.5, pullout: 1.3, tilt: 1.4, orbit: 1.6, drift: 0.9, top: 0.35 }
    const shade = SHADE[s.cam] ?? 1.3
    const mark = (list, withShade) => {
      const o = new Uint8Array(N)
      for (const ev of list) {
        for (let i = 0; i < N; i++) {
          const z = ev.z[i]
          if (!(Math.abs(z) > 0.15 || ev.a[i] > 0.3)) continue
          o[i] = 1
          if (!withShade || z <= 0.15) continue
          const x = i % C
          const y = (i - x) / C
          const reach = Math.ceil(z * RISE * shade)
          for (let k = 1; k <= reach && y - k >= 0; k++) o[(y - k) * C + x] = 1
        }
      }
      return o
    }
    const occCur = mark(evs, true)
    const occAll = prevEv ? mark([prevEv, ...evs], true) : occCur
    const occBare = mark(evs, false)
    let occ0 = occCur
    const occupied = (pad, src) => {
      occ0 = src
      // 往外扩 pad 格，再做二维前缀和：任意矩形里有几个占用格 O(1) 算出来
      const ps = new Int32Array((C + 1) * (R + 1))
      for (let y = 0; y < R; y++) {
        for (let x = 0; x < C; x++) {
          let v = 0
          for (let dy = -pad; dy <= pad && !v; dy++) for (let dx = -pad; dx <= pad && !v; dx++) {
            const xx = x + dx
            const yy = y + dy
            if (xx >= 0 && yy >= 0 && xx < C && yy < R && occ0[yy * C + xx]) v = 1
          }
          ps[(y + 1) * (C + 1) + x + 1] = v + ps[y * (C + 1) + x + 1] + ps[(y + 1) * (C + 1) + x] - ps[y * (C + 1) + x]
        }
      }
      return (x0, y0, x1, y1) => {
        x0 = clamp(x0, 0, C)
        x1 = clamp(x1, 0, C)
        y0 = clamp(y0, 0, R)
        y1 = clamp(y1, 0, R)
        if (x1 <= x0 || y1 <= y0) return 0
        return ps[y1 * (C + 1) + x1] - ps[y0 * (C + 1) + x1] - ps[y1 * (C + 1) + x0] + ps[y0 * (C + 1) + x0]
      }
    }
    const busyAll = occupied(2, occAll)
    const busy2 = occupied(2, occCur)
    const busy1 = occupied(1, occCur)
    const busyBare = occupied(1, occBare)
    occ0 = occBare
    // 贴近焦点拍的运镜（贴地、微距、升镜、拉远的开头、推近的结尾）：字放在焦点旁边、靠镜头这一侧（远处的字看不清 / 不在画里）
    const close = ['low', 'macro', 'crane', 'pullout', 'pushin'].includes(s.cam)
    const fp = s.focus || s.shapes?.[s.shapes.length - 1]?.focus || [80, 45]
    // 图形的中心（设计坐标）
    const sc0 = (() => {
      let sx = 0
      let sy = 0
      let n = 0
      for (let i = 0; i < N; i++) {
        if (!occ0[i]) continue
        sx += ((i % C) + 0.5) * (DW / C)
        sy += (Math.floor(i / C) + 0.5) * (DH / R)
        n++
      }
      return n ? [sx / n, sy / n] : [80, 45]
    })()
    const score = (px, py) => (close ? Math.hypot(px - fp[0], py - fp[1]) * 3 + Math.max(0, fp[1] - py) * 6 : Math.hypot(px - sc0[0], py - sc0[1]) * 1.4) + Math.abs(py - 84) * 0.15
    // 字前面（离镜头近的一侧，y 更大）要空出几格：高高的方块站在字前面，斜着看会把字的下半截挡掉。镜头越平，要空得越多
    const FRONT = { low: 10, macro: 8, dutch: 6, crane: 6, pushin: 6, pullout: 5, tilt: 5, orbit: 5, drift: 3, top: 0 }
    const front0 = FRONT[s.cam] ?? 4
    const search = (size, busy, allowHit, front) => {
      const tw = Math.max(...lines.map((l) => [...l].length)) * size * 1.2 + 1
      const th = lines.length * size * 1.55
      let best = null
      for (let py = th / 2 + 2; py <= DH - th / 2 - 1; py += 1.5) {
        for (let px = tw / 2 + 2; px <= DW - tw / 2 - 2; px += 2) {
          const hit = busy(Math.floor(((px - tw / 2) / DW) * C), Math.floor(((py - th / 2) / DH) * R), Math.ceil(((px + tw / 2) / DW) * C), Math.ceil(((py + th / 2) / DH) * R) + front)
          if (hit && !allowHit) continue
          const cost = score(px, py) + hit * 40
          if (!best || cost < best.cost) best = { cost, pos: [Math.round(px * 10) / 10, Math.round(py * 10) / 10], hit }
        }
      }
      return best
    }
    let found = null
    // 从最宽松的要求（原字号、四周两格缝、前面空出一截）一档档往下退
    // 先保字号：上一镜的图形、前面空一截、四周的缝一样样放宽，最后才缩字
    const half = Math.ceil(front0 / 2)
    const tiers = [[busyAll, 1, front0], [busy2, 1, front0], [busy2, 1, half], [busy1, 1, half], [busy1, 1, 0], [busy1, 0.88, 0], [busy1, 0.76, 0], [busy1, 0.66, 0], [busyBare, 0.66, 0]]
    for (const [busy, k, front] of tiers) {
      const r = search(size0 * k, busy, false, front)
      if (r) {
        found = { ...r, size: size0 * k }
        break
      }
    }
    if (!found) {
      const r = search(size0 * 0.66, busy1, true, 0)
      found = { ...r, size: size0 * 0.66 }
      MG.warn(`第 ${si + 1} 镜：图形把平面占满了，字只能压在图形上（换个小一点的图形、少写几个字，或者 textPos 指定位置）`)
    }
    s.autoTextPos = found.pos
    if (!s.textSize && found.size < size0 - 1e-6) s.autoTextSize = Math.round(found.size * 100) / 100
  }
  /** 这一镜字的大小（设计单位）：写了 textSize 用它，自动排字时为了避开图形可能缩小过 */
  const textSizeOf = (s) => s.textSize || s.autoTextSize || (['low', 'macro'].includes(s.cam) ? 8.2 : 6.4)

  // ── three.js ──
  const canvas = typeof opts.canvas === 'string' ? document.querySelector(opts.canvas) : opts.canvas
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(1)
  renderer.setSize(W, H, false)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(fallbackMood.bg)
  scene.fog = new THREE.FogExp2(fallbackMood.bg, fallbackMood.fog)
  const camera = new THREE.PerspectiveCamera(32, W / H, 0.5, 2000)

  const hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 0.6)
  scene.add(hemi)
  const key = new THREE.DirectionalLight(0xffffff, 2)
  key.position.set(-55, 95, 48)
  key.castShadow = true
  key.shadow.mapSize.set(4096, 4096)
  const sc = key.shadow.camera
  sc.left = -C * 0.62
  sc.right = C * 0.62
  sc.top = R * 0.75
  sc.bottom = -R * 0.75
  sc.near = 10
  sc.far = 300
  key.shadow.bias = -0.0018
  key.shadow.normalBias = 0.3
  key.shadow.radius = 3
  scene.add(key)
  scene.add(key.target)

  // 方块下面一大片地面（贴地看时远处不露空）
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 1 }))
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -0.6
  ground.receiveShadow = true
  scene.add(ground)

  // 印在方块顶面的字（整片一张大图，按世界坐标 xz 贴到每块的顶面）
  const TW = 2560
  const TH = Math.round((TW * R) / C)
  const decal = document.createElement('canvas')
  decal.width = TW
  decal.height = TH
  const dg = decal.getContext('2d', { willReadFrequently: true })
  const decalTex = new THREE.CanvasTexture(decal)
  decalTex.colorSpace = THREE.SRGBColorSpace
  decalTex.flipY = false
  decalTex.anisotropy = 8
  decalTex.minFilter = THREE.LinearMipmapLinearFilter
  decalTex.generateMipmaps = true

  const geo = new THREE.BoxGeometry(0.9, 1, 0.9)
  geo.translate(0, 0.5, 0)
  const glowAttr = new THREE.InstancedBufferAttribute(new Float32Array(N), 1)
  geo.setAttribute('aGlow', glowAttr)
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0.02 })
  const uni = { uDecal: { value: decalTex }, uHalf: { value: new THREE.Vector2(C / 2, R / 2) }, uGlowColor: { value: new THREE.Color(fallbackMood.accent) }, uGlowGain: { value: 1.25 } }
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni)
    sh.vertexShader =
      'attribute float aGlow;\nvarying vec2 vBfXZ;\nvarying float vBfUp;\nvarying float vBfGlow;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n  vec4 bfWorld = modelMatrix * instanceMatrix * vec4(transformed, 1.0);\n  vBfXZ = bfWorld.xz;\n  vBfUp = normal.y;\n  vBfGlow = aGlow;'
      )
    sh.fragmentShader =
      'uniform sampler2D uDecal;\nuniform vec2 uHalf;\nuniform vec3 uGlowColor;\nuniform float uGlowGain;\nvarying vec2 vBfXZ;\nvarying float vBfUp;\nvarying float vBfGlow;\n' +
      sh.fragmentShader
        .replace(
          '#include <color_fragment>',
          '#include <color_fragment>\n  float bfTop = smoothstep(0.6, 0.9, vBfUp);\n  vec2 bfUv = vec2(vBfXZ.x / (2.0 * uHalf.x) + 0.5, vBfXZ.y / (2.0 * uHalf.y) + 0.5);\n  vec4 bfD = texture2D(uDecal, bfUv);\n  diffuseColor.rgb = mix(diffuseColor.rgb, bfD.rgb, bfD.a * bfTop);'
        )
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += uGlowColor * vBfGlow * uGlowGain * (0.35 + 0.65 * bfTop);')
  }
  const inst = new THREE.InstancedMesh(geo, mat, N)
  inst.castShadow = true
  inst.receiveShadow = true
  inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  inst.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3)
  inst.instanceColor.setUsage(THREE.DynamicDrawUsage)
  inst.frustumCulled = false
  scene.add(inst)
  const M = inst.instanceMatrix.array
  const COL = inst.instanceColor.array
  const GLOW = glowAttr.array
  const wx = new Float32Array(N)
  const wz = new Float32Array(N)
  const hs = new Float32Array(N)
  for (let i = 0; i < N; i++) {
    const cx = i % C
    const cy = Math.floor(i / C)
    wx[i] = cx - (C - 1) / 2
    wz[i] = cy - (R - 1) / 2
    hs[i] = hash(i * 0.917 + 7.7)
    M.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, wx[i], -BASE, wz[i], 1], i * 16)
  }

  // 外圈：图形区外面再铺一大圈平的方块（不变形、不逐帧更新），斜着看 / 贴地看 / 环绕时也看不到平面的边，平面一直铺到雾里
  const EX = Math.round(C * 0.75)
  const EZ = Math.round(R * 1.15)
  const apronCount = (C + EX * 2) * (R + EZ * 2) - N
  const apronMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(fallbackMood.low), roughness: 0.82, metalness: 0.02 })
  const apron = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 1, 0.9).translate(0, 0.5, 0), apronMat, apronCount)
  {
    const m4 = new THREE.Matrix4()
    let k = 0
    for (let cy = -EZ; cy < R + EZ; cy++) {
      for (let cx = -EX; cx < C + EX; cx++) {
        if (cx >= 0 && cx < C && cy >= 0 && cy < R) continue
        // 离图形区越远越往下沉一点点（极轻的起伏，远处不像一张死平的板）
        const far = Math.max(0, Math.max(-cx, cx - C + 1) / EX, Math.max(-cy, cy - R + 1) / EZ)
        const h = BASE - far * 0.35 + (hash(cx * 13.1 + cy * 7.7) - 0.5) * 0.05
        m4.makeScale(1, h, 1).setPosition(cx - (C - 1) / 2, -BASE, cy - (R - 1) / 2)
        apron.setMatrixAt(k++, m4)
      }
    }
  }
  apron.receiveShadow = true
  apron.castShadow = false
  apron.frustumCulled = false
  scene.add(apron)

  const composer = new EffectComposer(renderer)
  composer.setPixelRatio(1)
  composer.setSize(W, H)
  composer.addPass(new RenderPass(scene, camera))
  const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.5, 0.45, 0.88)
  composer.addPass(bloom)
  composer.addPass(new OutputPass())

  // 暗角（亮色调换成很淡的暖色暗角，暗色调是黑的）
  let vignette = null
  let vigKey = ''
  const ui = typeof opts.ui === 'string' ? document.querySelector(opts.ui) : opts.ui
  if (ui) {
    vignette = document.createElement('div')
    vignette.style.cssText = 'position:absolute;inset:0;pointer-events:none;'
    ui.appendChild(vignette)
  }

  // ── 色调：每个镜头一个，换镜头时渐变 ──
  const moodColors = (m) => ({
    bg: new THREE.Color(m.bg),
    low: new THREE.Color(m.low),
    high: new THREE.Color(m.high),
    sink: new THREE.Color(m.sink),
    accent: new THREE.Color(m.accent),
    sky: new THREE.Color(m.sky),
    ground: new THREE.Color(m.ground),
    key: new THREE.Color(m.key),
    keyI: m.keyI,
    hemiI: m.hemiI,
    fog: m.fog,
    exposure: m.exposure ?? 1,
    ink: m.ink
  })
  const moodOf = (s) => moodColors(moods.get(s?.mood) || fallbackMood)
  const shotMood = shots.map(moodOf)
  const cur = moodColors(fallbackMood)
  const tmpC = new THREE.Color()
  const blendMood = (a, b, k) => {
    for (const n of ['bg', 'low', 'high', 'sink', 'accent', 'sky', 'ground', 'key']) cur[n].copy(a[n]).lerp(b[n], k)
    cur.keyI = lerp(a.keyI, b.keyI, k)
    cur.hemiI = lerp(a.hemiI, b.hemiI, k)
    cur.fog = lerp(a.fog, b.fog, k)
    cur.exposure = lerp(a.exposure, b.exposure, k)
    cur.ink = k < 0.5 ? a.ink : b.ink
  }

  // ── 运镜 ──
  const center = new THREE.Vector3(0, 0, 0)
  const world = (p) => {
    const [cx, cy] = cellOf(p)
    return new THREE.Vector3(cx - (C - 1) / 2, 0, cy - (R - 1) / 2)
  }
  const span = Math.max(C / (W / H), R) // 俯拍装下整片要多高（按竖直视角 32°）
  const topH = (span / 2 / Math.tan(16 * DEG)) * 1.02
  const sph = (target, dist, el, az) =>
    target.clone().add(new THREE.Vector3(Math.sin(az * DEG) * Math.cos(el * DEG) * dist, Math.sin(el * DEG) * dist, Math.cos(az * DEG) * Math.cos(el * DEG) * dist))
  const pose = (s, lt) => {
    const dur = Math.max(0.5, s.end - s.at)
    const u = c01(lt / dur)
    const e = EASE.cubicInOut(u)
    const f = world(s.focus || s.shapes?.[0]?.focus)
    const mid = (k) => center.clone().lerp(f, k)
    let target
    let pos
    let roll = 0
    switch (s.cam) {
      case 'tilt':
        target = mid(0.4)
        pos = sph(target, topH * 0.95 * (1 - 0.12 * u), 56, -6 + 8 * u)
        break
      case 'low':
        target = f.clone().add(new THREE.Vector3(0, 2, 0))
        pos = sph(target, topH * 0.58, 16, -30 + 36 * u)
        break
      case 'crane':
        target = f.clone().lerp(center, 0.3 * e)
        pos = sph(target, topH * (0.36 + 0.64 * e), 9 + 79 * e, 18 * (1 - e))
        break
      case 'pullout': {
        const k = Math.pow(e, 1.15)
        target = f.clone().lerp(center, 0.5 * k)
        pos = sph(target, topH * 0.34 + topH * 0.72 * k, 58 + 30 * k, 10 * (1 - u))
        break
      }
      case 'pushin':
        target = center.clone().lerp(f, e)
        pos = sph(target, topH * 1.04 - topH * 0.46 * e, 86 - 28 * e, -6 * e)
        break
      case 'orbit':
        target = mid(0.6)
        pos = sph(target, topH * 0.78, 40, -35 + 70 * u)
        break
      case 'macro':
        target = f.clone().add(new THREE.Vector3(0, 1.5, 0))
        pos = sph(target, topH * 0.3, 20, -40 + 50 * u)
        break
      case 'dutch':
        target = mid(0.5)
        pos = sph(target, topH * 0.82, 52, 20 - 15 * u)
        roll = (9 - 4 * u) * DEG
        break
      case 'drift':
        target = mid(0.3).add(new THREE.Vector3(Math.sin(u * Math.PI) * 4, 0, Math.cos(u * Math.PI * 0.7) * 2))
        pos = sph(target, topH * 0.9, 68, 8 * Math.sin(u * Math.PI))
        break
      case 'top':
      default:
        target = mid(0.25)
        pos = sph(target, topH * (1.04 - 0.1 * u), 88.5, 0)
        roll = Math.sin(u * Math.PI) * 1.2 * DEG
        break
    }
    return { pos, target, roll }
  }

  // ── 取景修正：每一镜在字显出来的那几秒里抽几个时间点试拍，字（远景镜头连图形一起）出了画面就把镜头往字那边挪、往后退，
  //    直到都装得下（一镜一个固定修正：镜头运动照样顺，不会一跳一跳）──
  const probe = new THREE.PerspectiveCamera(32, W / H, 0.5, 2000)
  const v3 = new THREE.Vector3()
  const toWorld = (x, y, h = 0.6) => new THREE.Vector3((x / DW) * C - C / 2, h, (y / DH) * R - R / 2)
  const textBox = (s) => {
    const lines = s.text ? String(s.text).split(/[\/|\n]/).map((x) => x.trim()).filter(Boolean) : []
    if (!lines.length) return null
    const size = textSizeOf(s)
    const [px, py] = Array.isArray(s.textPos) ? s.textPos : s.autoTextPos || [80, 84]
    const tw = (Math.max(...lines.map((l) => [...l].length)) * 1.18 * size) / 2 + 1.5
    const th = (lines.length * 1.55 * size) / 2 + 1
    return { pts: [toWorld(px - tw, py - th), toWorld(px + tw, py - th), toWorld(px - tw, py + th), toWorld(px + tw, py + th)], center: toWorld(px, py, 0) }
  }
  const shapeBox = (si) => {
    const ev = events.filter((e) => e.shot === si).pop()
    if (!ev) return []
    let x0 = Infinity
    let x1 = -Infinity
    let y0 = Infinity
    let y1 = -Infinity
    let top = 0
    for (let i = 0; i < N; i++) {
      const z = ev.z[i]
      if (Math.abs(z) < 0.08) continue
      const cx = i % C
      const cy = (i - cx) / C
      x0 = Math.min(x0, cx)
      x1 = Math.max(x1, cx)
      y0 = Math.min(y0, cy)
      y1 = Math.max(y1, cy)
      top = Math.max(top, z * RISE)
    }
    if (!Number.isFinite(x0)) return []
    const W0 = (x) => x - (C - 1) / 2
    const Z0 = (y) => y - (R - 1) / 2
    return [new THREE.Vector3(W0(x0), top, Z0(y0)), new THREE.Vector3(W0(x1), top, Z0(y0)), new THREE.Vector3(W0(x0), 0, Z0(y1)), new THREE.Vector3(W0(x1), 0, Z0(y1))]
  }
  const fits = (p, pts) => {
    probe.position.copy(p.pos)
    probe.up.set(0, 1, 0)
    probe.lookAt(p.target)
    if (p.roll) probe.rotateZ(p.roll)
    probe.updateMatrixWorld()
    return pts.every((q) => {
      v3.copy(q).project(probe)
      // 留出安全边（左右 7%、上下 8%）；在镜头后面也算不行
      return v3.z < 1 && Math.abs(v3.x) < 0.86 && v3.y > -0.84 && v3.y < 0.86
    })
  }
  const applyFix = (p, fix) => {
    if (!fix) return p
    const target = p.target.clone().lerp(fix.toward, fix.shift)
    const pos = target.clone().add(p.pos.clone().sub(p.target).multiplyScalar(fix.scale))
    return { pos, target, roll: p.roll }
  }
  const CLOSE = new Set(['macro', 'pushin', 'pullout', 'low', 'crane'])
  for (const [si, s] of shots.entries()) {
    const tb = textBox(s)
    const near = CLOSE.has(s.cam)
    const pts = [...(tb ? tb.pts : []), ...(near ? [] : shapeBox(si))]
    if (!pts.length) continue
    const dur = Math.max(0.5, s.end - s.at)
    const tStart = s.textAt ?? Math.min(1.6, dur * 0.3)
    // 字显出来以后的几个时间点（没有字的远景镜头：成形以后）
    const from = tb ? tStart + 0.4 : Math.min(2, dur * 0.4)
    const samples = [from, (from + dur - 0.8) / 2, dur - 0.8].filter((x) => x > 0 && x < dur)
    const toward = tb ? tb.center : center.clone()
    for (let k = 0; k <= 16; k++) {
      // 先往字那边挪，挪到头了再往后退（最多退 1.45 倍）
      const fix = k ? { toward, shift: Math.min(0.6, k * 0.075), scale: 1 + Math.max(0, k - 5) * 0.04 } : null
      if (samples.every((lt) => fits(applyFix(pose(s, lt), fix), pts))) {
        s.camFix = fix
        break
      }
      if (k === 16) s.camFix = fix
    }
  }
  const posed = (s, lt) => applyFix(pose(s, lt), s.camFix)

  const camAt = (t) => {
    let i = shots.length - 1
    while (i > 0 && shots[i].at > t) i -= 1
    const s = shots[Math.max(0, i)]
    if (!s) return { pos: new THREE.Vector3(0, topH, 1), target: center.clone(), roll: 0, si: 0, k: 1 }
    const lt = t - s.at
    const p = posed(s, lt)
    const prev = shots[i - 1]
    const fly = Math.min(FLY, (s.end - s.at) * 0.45)
    if (!prev || s.cut || lt >= fly) return { ...p, si: i, k: 1 }
    const q = posed(prev, s.at - prev.at)
    const k = EASE.cubicInOut(lt / fly)
    const pos = q.pos.clone().lerp(p.pos, k)
    // 两个镜头离得远：中途抬高一点，像在空中飞过去
    pos.y += Math.sin(k * Math.PI) * Math.min(28, q.pos.distanceTo(p.pos) * 0.18)
    return { pos, target: q.target.clone().lerp(p.target, k), roll: lerp(q.roll, p.roll, k), si: i, k }
  }

  // ── 字：每个镜头的字印在平面上，一个字一个字显出来 ──
  const textLift = new Float32Array(N)
  let decalKey = ''
  const small = document.createElement('canvas')
  small.width = C
  small.height = R
  const sg = small.getContext('2d', { willReadFrequently: true })
  const drawDecal = (t, si, ink) => {
    const s = shots[si]
    const lines = s && s.text ? String(s.text).split(/[\/|\n]/).map((x) => x.trim()).filter(Boolean) : []
    let state = []
    let alphaOut = 1
    if (lines.length) {
      const total = lines.reduce((n, l) => n + [...l].length, 0)
      const tAt = s.at + (s.textAt ?? Math.min(1.6, (s.end - s.at) * 0.3))
      const tDur = s.textDur ?? Math.min(2.6, 0.12 * total + 0.4)
      const fadeOutAt = s.end - 0.75
      alphaOut = 1 - c01((t - fadeOutAt) / 0.65)
      let k = 0
      state = lines.map((l) =>
        [...l].map((ch) => {
          const at = tAt + (total > 1 ? (k / (total - 1)) * tDur : 0)
          k += 1
          return { ch, a: c01((t - at) / 0.45) }
        })
      )
    }
    const keyNow = JSON.stringify([si, ink, Math.round(alphaOut * 24), state.map((l) => l.map((c) => Math.round(c.a * 12)))])
    if (keyNow === decalKey) return
    decalKey = keyNow
    dg.clearRect(0, 0, TW, TH)
    if (state.length && alphaOut > 0) {
      const kx = TW / DW
      const size = textSizeOf(s) * kx
      const pos = Array.isArray(s.textPos) ? s.textPos : s.autoTextPos || [80, 84]
      const lh = size * 1.55
      const y0 = pos[1] * (TH / DH) - ((state.length - 1) * lh) / 2
      dg.font = `${s.textWeight || 600} ${size.toFixed(1)}px ${FONTS[s.textFont || 'serif'] || FONTS.serif}`
      dg.textBaseline = 'middle'
      dg.fillStyle = ink
      const gap = size * 0.18
      state.forEach((line, li) => {
        const widths = line.map((c) => dg.measureText(c.ch).width)
        const total = widths.reduce((a, b) => a + b, 0) + gap * (line.length - 1)
        let x = pos[0] * kx - total / 2
        line.forEach((c, ci) => {
          if (c.a > 0) {
            dg.globalAlpha = c.a * alphaOut
            dg.fillText(c.ch, x, y0 + li * lh + (1 - c.a) * size * 0.12)
          }
          x += widths[ci] + gap
        })
      })
      dg.globalAlpha = 1
    }
    decalTex.needsUpdate = true
    // 字底下的方块微微凸起一点（像压印）
    sg.clearRect(0, 0, C, R)
    sg.drawImage(decal, 0, 0, C, R)
    const d = sg.getImageData(0, 0, C, R).data
    for (let i = 0; i < N; i++) textLift[i] = d[i * 4 + 3] / 255
  }

  // ── 声音：换镜头一声很轻的风、亮起来的东西一声铃 ──
  if (opts.sfx !== false) {
    shots.forEach((s, i) => {
      if (i > 0 && !s.cut) MG.sfx('whoosh-soft', { at: s.at + 0.1, gain: -22 })
      if (i > 0 && s.cut) MG.sfx('drama-chord', { at: s.at, gain: -20 })
    })
    for (const [k, ev] of events.entries()) {
      const had = k > 0 && events[k - 1].a.some((v) => v > 0.5)
      if (!had && ev.a.some((v) => v > 0.5)) MG.sfx('chime', { at: ev.t + ev.spread * 0.6, gain: -24 })
    }
  }

  // ── 每帧（整帧只由 t 算出来：放 onRender，只在出图的帧跑；预览跳到后面不用一帧帧推过去）──
  const lastEvent = (t, i) => {
    for (let k = events.length - 1; k >= 0; k--) if (events[k].t + events[k].delay[i] <= t) return k
    return -1
  }
  MG.onRender((t) => {
    const c = camAt(t)
    const si = c.si
    const s = shots[si]
    // 色调
    const ms = shotMood[si] || cur
    if (si > 0 && c.k < 1 && !s?.cut) blendMood(shotMood[si - 1], ms, c.k)
    else blendMood(ms, ms, 1)
    scene.background.copy(cur.bg)
    scene.fog.color.copy(cur.bg)
    scene.fog.density = cur.fog
    // 外圈方块和地面跟着色调走（地面再远处接着外圈，颜色接近，边界融进雾里）
    apronMat.color.copy(cur.low)
    ground.material.color.copy(cur.low).lerp(cur.bg, 0.35)
    hemi.color.copy(cur.sky)
    hemi.groundColor.copy(cur.ground)
    hemi.intensity = cur.hemiI
    key.color.copy(cur.key)
    key.intensity = cur.keyI
    uni.uGlowColor.value.copy(cur.accent)
    renderer.toneMappingExposure = cur.exposure
    if (vignette) {
      const light = cur.bg.r * 0.3 + cur.bg.g * 0.59 + cur.bg.b * 0.11 > 0.45
      const vk = light ? 'l' : 'd'
      if (vk !== vigKey) {
        vigKey = vk
        vignette.style.background = light ? 'radial-gradient(ellipse at 50% 48%, rgba(120,60,60,0) 58%, rgba(120,60,60,0.16) 100%)' : 'radial-gradient(ellipse at 50% 48%, rgba(0,0,0,0) 52%, rgba(0,0,0,0.55) 100%)'
      }
    }
    drawDecal(t, si, cur.ink)

    // 停留：镜头成形以后加上去的动静
    const idle = s?.idle || 'breathe'
    const holdFrom = s ? s.at + 1.8 : 0
    const ramp = s ? c01((t - holdFrom) / 1.2) : 0
    const ev0 = events.filter((e) => e.shot === si).pop()
    const drips = ev0?.drips || []
    const rainDrops = []
    if (idle === 'rain' && ramp > 0) {
      const slot = 0.16
      const n0 = Math.floor(t / slot)
      for (let n = n0 - 10; n <= n0; n++) {
        const tn = n * slot
        const age = t - tn
        if (age < 0 || age > 1.6) continue
        rainDrops.push([hash(n * 1.31) * C, hash(n * 2.77 + 4.1) * R, age])
      }
    }
    const fadeK = idle === 'fade' && s ? 1 - 0.7 * c01((t - holdFrom) / Math.max(1, s.end - holdFrom)) : 1
    const beat = (() => {
      if (idle !== 'heartbeat') return 0
      const ph = t % 1.15
      return Math.exp(-((ph - 0.0) ** 2) / 0.004) + 0.7 * Math.exp(-((ph - 0.24) ** 2) / 0.004)
    })()

    for (let i = 0; i < N; i++) {
      const k = lastEvent(t, i)
      let z = 0
      let a = 0
      let glowBump = 0
      if (k >= 0) {
        const ev = events[k]
        const from = k > 0 ? events[k - 1].z : zero
        const fromA = k > 0 ? events[k - 1].a : zero
        const p = c01((t - ev.t - ev.delay[i]) / ev.dur)
        if (ev.two) {
          z = p < 0.4 ? lerp(from[i], 0, EASE.cubicInOut(p / 0.4)) : lerp(0, ev.z[i], EASE.cubicInOut((p - 0.4) / 0.6))
        } else z = lerp(from[i], ev.z[i], ev.ease(p))
        a = lerp(fromA[i], ev.a[i], c01(p * 1.4))
        // 扫描亮带只给真正在升降的方块，平地不亮（否则整片平地会亮成一个大色块）；亮带收窄到前 45%
        if (ev.scanGlow && p > 0 && p < 0.45 && Math.abs(ev.z[i] - from[i]) > 0.05) glowBump = Math.sin((p / 0.45) * Math.PI) * 0.07
      }
      if (ramp > 0) {
        const cx = i % C
        const cy = (i - cx) / C
        const raised = Math.abs(z) > 0.06 ? 1 : 0.25
        if (idle === 'breathe') z += 0.07 * ramp * raised * Math.sin((t / 4.5) * Math.PI * 2 - (Math.hypot(cx - C / 2, cy - R / 2) * 0.05))
        else if (idle === 'float') z += 0.04 * ramp * Math.sin(t * 1.3 + hs[i] * 6.283)
        else if (idle === 'heartbeat') {
          if (z > 0.06) z *= 1 + beat * 0.22 * ramp
          a += beat * 0.25 * ramp * (z > 0.06 ? 1 : 0)
        } else if (idle === 'tide') z += 0.12 * ramp * Math.sin(cx * 0.24 + cy * 0.08 - t * 1.6)
        else if (idle === 'shimmer') {
          if (a > 0.15) a *= 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 2.6 + hs[i] * 40))
        } else if (idle === 'rain') {
          for (const [x, y, age] of rainDrops) {
            const d = Math.hypot(cx - x, cy - y)
            const r = age * 11
            if (Math.abs(d - r) < 2.5) z += Math.exp(-((d - r) ** 2) / 1.4) * 0.16 * (1 - age / 1.6) * ramp
          }
        } else if (idle === 'drip') {
          drips.forEach(([x, y], di) => {
            const per = 2.6
            const age = (t + di * 1.3) % per
            if (age > 2.2) return
            const yy = y + 1.2 + age * age * 3.2
            const d2 = (cx - x) ** 2 + ((cy - yy) * 0.8) ** 2
            if (d2 < 9) {
              const g = Math.exp(-d2 / 1.6) * (1 - age / 2.2) * ramp
              z += g * 0.35
              a += g
            }
          })
        }
        if (idle === 'fade') z *= fadeK
      }
      z += textLift[i] * 0.05
      const h = z >= 0 ? z * RISE : z * SINK
      // 矩阵：底在 -BASE，顶在 h
      const o = i * 16
      M[o + 5] = BASE + h
      // 颜色：低 → 高（升起来的更亮），沉下去更暗；强调色盖上去
      if (h >= 0) tmpC.copy(cur.low).lerp(cur.high, smooth(0, RISE * 0.85, h))
      else tmpC.copy(cur.low).lerp(cur.sink, c01(-h / SINK))
      const aa = c01(a)
      if (aa > 0.01) tmpC.lerp(cur.accent, aa * 0.85)
      COL[i * 3] = tmpC.r
      COL[i * 3 + 1] = tmpC.g
      COL[i * 3 + 2] = tmpC.b
      GLOW[i] = aa * aa * 0.55 + glowBump
    }
    inst.instanceMatrix.needsUpdate = true
    inst.instanceColor.needsUpdate = true
    glowAttr.needsUpdate = true

    // 镜头（加一点手持的呼吸）
    const sway = new THREE.Vector3(Math.sin(t * 0.37) * 0.25, Math.sin(t * 0.29 + 1) * 0.18, Math.cos(t * 0.31) * 0.25)
    camera.position.copy(c.pos).add(sway)
    camera.up.set(0, 1, 0)
    camera.lookAt(c.target)
    if (c.roll) camera.rotateZ(c.roll)
    camera.updateMatrixWorld()
    composer.render()
  })
  return { THREE, scene, camera, renderer, mesh: inst }
}
