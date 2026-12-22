/**
 * 题材动效 · 生日（bd-）：生日 vlog、派对、祝福视频、长辈寿宴常用包装。
 * 每个都是独立设计（奶油蛋糕吹蜡烛、气球束、铝膜数字气球、三角旗、拆礼盒、礼花筒、霓虹灯牌、寿字金章……），
 * 视觉统一在「暖色奶油 + 糖果色 + 金色高光」上。参数名避开外层通用控制（见 kit RESERVED_PARAM_KEYS）。
 */
import type { MotionAssetDef } from '../motion'
import {
  E,
  HALO,
  P,
  TAU,
  clamp,
  dot,
  fillRR,
  fract,
  glass,
  glow,
  hash,
  heart,
  lerp,
  lin,
  line,
  measure,
  mixColor,
  motion,
  photo,
  photoCircle,
  radial,
  rgba,
  rr,
  scribbleRing,
  setFont,
  shade,
  shadow,
  shakeAt,
  sheen,
  noShadow,
  star,
  strokeRR,
  text,
  zone,
  type C,
  type Fam
} from './kit'

const CANDY = ['#FF5C8A', '#FFB020', '#4FC3F7', '#7C4DFF', '#22C55E', '#FF7A45']
const CREAM = '#FFF4E6'
const GOLD = '#F5C451'

/** 按「;；|\n」切条目 */
const items = (s: string, n = 8): string[] =>
  s
    .split(/[;；|\n]+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, n)

/** 烛火：外焰 + 内焰 + 光晕，k 为熄灭进度（0 正常燃烧，1 熄灭） */
function flame(c: C, x: number, y: number, s: number, t: number, seed: number, k = 0): void {
  if (k >= 1) return
  const a = 1 - k
  const fl = 1 + Math.sin(t * 13 + seed) * 0.08 + Math.sin(t * 7.3 + seed * 2) * 0.06
  const sway = Math.sin(t * 5 + seed) * s * 0.12
  const hgt = s * 1.6 * fl * (1 - k * 0.6)
  c.save()
  c.globalCompositeOperation = 'lighter'
  glow(c, x, y - hgt * 0.45, s * 2.6, '#FFB347', 0.5 * a)
  c.restore()
  c.save()
  c.globalAlpha *= a
  c.beginPath()
  c.moveTo(x, y)
  c.bezierCurveTo(x - s * 0.55, y - hgt * 0.25, x - s * 0.3 + sway, y - hgt * 0.75, x + sway, y - hgt)
  c.bezierCurveTo(x + s * 0.3 + sway, y - hgt * 0.75, x + s * 0.55, y - hgt * 0.25, x, y)
  c.fillStyle = lin(c, 0, y - hgt, 0, y, ['#FFF2B0', '#FFB020', '#FF6A00'])
  c.fill()
  c.beginPath()
  c.ellipse(x + sway * 0.4, y - hgt * 0.28, s * 0.18, hgt * 0.22, 0, 0, TAU)
  c.fillStyle = 'rgba(80,140,255,0.55)'
  c.fill()
  c.restore()
}

/** 一缕上飘的青烟（熄灭后），p 为 0..1 的飘散进度 */
function smoke(c: C, x: number, y: number, s: number, p: number, seed: number): void {
  if (p <= 0 || p >= 1) return
  c.save()
  c.strokeStyle = `rgba(220,220,230,${0.55 * (1 - p)})`
  c.lineWidth = Math.max(1, s * 0.25 * (1 - p * 0.5))
  c.lineCap = 'round'
  c.beginPath()
  const H = s * 6 * p
  for (let i = 0; i <= 16; i++) {
    const q = i / 16
    const xx = x + Math.sin(q * 6 + seed + p * 4) * s * 0.6 * q
    const yy = y - H * q
    if (i) c.lineTo(xx, yy)
    else c.moveTo(xx, yy)
  }
  c.stroke()
  c.restore()
}

/** 一个气球（椭圆 + 打结 + 高光 + 绳子），返回打结点 */
function balloon(c: C, x: number, y: number, r: number, col: string, tilt: number, strLen: number, t: number, seed: number): [number, number] {
  c.save()
  c.translate(x, y)
  c.rotate(tilt)
  c.beginPath()
  c.moveTo(0, r * 1.18)
  c.bezierCurveTo(-r * 1.25, r * 0.7, -r * 1.05, -r * 1.12, 0, -r * 1.12)
  c.bezierCurveTo(r * 1.05, -r * 1.12, r * 1.25, r * 0.7, 0, r * 1.18)
  c.fillStyle = radial(c, -r * 0.35, -r * 0.45, r * 0.1, r * 1.4, [shade(col, 0.35), col, shade(col, -0.35)])
  c.fill()
  // 高光
  c.beginPath()
  c.ellipse(-r * 0.38, -r * 0.5, r * 0.16, r * 0.3, -0.5, 0, TAU)
  c.fillStyle = 'rgba(255,255,255,0.55)'
  c.fill()
  // 结
  c.beginPath()
  c.moveTo(0, r * 1.16)
  c.lineTo(-r * 0.12, r * 1.3)
  c.lineTo(r * 0.12, r * 1.3)
  c.closePath()
  c.fillStyle = shade(col, -0.25)
  c.fill()
  c.restore()
  const kx = x - Math.sin(tilt) * r * 1.3
  const ky = y + Math.cos(tilt) * r * 1.3
  // 绳子（S 形轻摆）
  c.save()
  c.strokeStyle = 'rgba(255,255,255,0.75)'
  c.lineWidth = Math.max(1, r * 0.03)
  c.beginPath()
  c.moveTo(kx, ky)
  for (let i = 1; i <= 12; i++) {
    const q = i / 12
    c.lineTo(kx + Math.sin(q * 5 + t * 2 + seed) * r * 0.12 * q, ky + strLen * q)
  }
  c.stroke()
  c.restore()
  return [kx, ky]
}

/** 彩屑（矩形 + 圆点 + 细条，三维翻转），在 [x,y,w,h] 区域按 T 下落；同色合批 */
function confettiFall(c: C, n: number, x: number, y: number, w: number, h: number, T: number, s: number, seed: number, cols: string[] = CANDY, a = 1): void {
  for (let ci = 0; ci < cols.length; ci++) {
    c.beginPath()
    for (let i = ci; i < n; i += cols.length) {
      const sp = 0.12 + hash(i, seed) * 0.12
      const p = fract(T * sp + hash(i, seed + 1))
      const px = x + hash(i, seed + 2) * w + Math.sin(T * 2 + i) * s * 2
      const py = y + p * h
      const rot = T * (2 + hash(i, seed + 3) * 4) + i
      const flip = Math.abs(Math.cos(rot))
      const kind = i % 3
      const sz = s * (0.6 + hash(i, seed + 4) * 0.6)
      if (kind === 1) {
        c.moveTo(px + sz * 0.45, py)
        c.arc(px, py, sz * 0.45, 0, TAU)
      } else {
        const cw = kind === 0 ? sz : sz * 0.35
        const ch = (kind === 0 ? sz * 0.6 : sz * 1.4) * Math.max(0.15, flip)
        const ca = Math.cos(rot * 0.7)
        const sa = Math.sin(rot * 0.7)
        const pts: Array<[number, number]> = [
          [-cw / 2, -ch / 2],
          [cw / 2, -ch / 2],
          [cw / 2, ch / 2],
          [-cw / 2, ch / 2]
        ]
        pts.forEach(([qx, qy], j) => {
          const rx = px + qx * ca - qy * sa
          const ry = py + qx * sa + qy * ca
          if (j) c.lineTo(rx, ry)
          else c.moveTo(rx, ry)
        })
        c.closePath()
      }
    }
    c.fillStyle = rgba(cols[ci], a)
    c.fill()
  }
}

const BIRTHDAY_A: MotionAssetDef[] = [
  motion({
    id: 'bd-cake-candles',
    name: '吹蜡烛',
    cat: 'birthday',
    sec: 8,
    build: 3.8,
    note: '奶油生日蛋糕吹蜡烛：一个两层奶油蛋糕（侧面有流下来的巧克力淋面、顶部一圈裱花奶油和彩色糖针，底下金色蛋糕托）从下方升起，顶上一排彩色螺纹蜡烛依次点燃（火苗会摇曳、有暖光晕），停一会儿后一阵风从左往右吹过，火苗一个个被吹灭、冒出袅袅青烟，紧接着顶部的祝福大字和名字弹出、两侧落彩屑。生日许愿、吹蜡烛瞬间、生日 vlog 高潮用',
    params: [P.text('text', '祝福', '生日快乐'), P.text('name', '名字', '小满 · 18 岁'), P.num('n', '蜡烛数', 5, 1, 9, 1), P.accent('#FF5C8A')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#FF5C8A')
      const kIn = m.k(0, 0.8, E.out3)
      if (kIn <= 0) return
      const n = Math.round(clamp(m.n('n', 5), 1, 9))
      const CW = m.P ? w * 0.62 : h * 0.6
      const cx = w / 2
      const base = (m.P ? h * 0.66 : h * 0.8) + (1 - kIn) * h * 0.4
      const t1 = CW * 0.22
      const t2 = CW * 0.2
      const w1 = CW
      const w2 = CW * 0.72
      const ry = CW * 0.08
      // 蛋糕托
      shadow(c, 'rgba(0,0,0,0.45)', CW * 0.06, CW * 0.02)
      c.beginPath()
      c.ellipse(cx, base + ry * 0.4, w1 * 0.62, ry * 1.3, 0, 0, TAU)
      c.fillStyle = lin(c, cx - w1 * 0.6, 0, cx + w1 * 0.6, 0, ['#B8862F', '#F5D27A', '#B8862F'])
      c.fill()
      noShadow(c)
      const layer = (yb: number, lw: number, lh: number, body: string, seed: number): void => {
        const yt = yb - lh
        // 侧面
        c.beginPath()
        c.ellipse(cx, yb, lw / 2, ry, 0, 0, Math.PI)
        c.lineTo(cx - lw / 2, yt)
        c.ellipse(cx, yt, lw / 2, ry, 0, Math.PI, 0, true)
        c.closePath()
        c.fillStyle = lin(c, cx - lw / 2, 0, cx + lw / 2, 0, [shade(body, -0.25), body, shade(body, 0.12), shade(body, -0.2)])
        c.fill()
        // 淋面（顶部一圈 + 不规则滴落）
        c.beginPath()
        c.moveTo(cx - lw / 2, yt)
        const N = 14
        for (let i = 0; i <= N; i++) {
          const q = i / N
          const x = cx - lw / 2 + lw * q
          const ey = yt + Math.sin(q * Math.PI) * ry
          const drip = hash(i, seed) > 0.45 ? lh * (0.18 + hash(i, seed + 1) * 0.32) : lh * 0.08
          const xm = x - lw / N / 2
          if (i) {
            c.quadraticCurveTo(xm, ey + drip * 1.15, x, ey + lh * 0.06)
          } else c.lineTo(x, ey + lh * 0.06)
        }
        c.lineTo(cx + lw / 2, yt)
        c.ellipse(cx, yt, lw / 2, ry, 0, 0, Math.PI, true)
        c.closePath()
        c.fillStyle = lin(c, 0, yt - ry, 0, yt + lh * 0.4, ['#7A3E22', '#4A2212'])
        c.fill()
        // 顶面
        c.beginPath()
        c.ellipse(cx, yt, lw / 2, ry, 0, 0, TAU)
        c.fillStyle = lin(c, 0, yt - ry, 0, yt + ry, ['#8A4A2A', '#5A2A16'])
        c.fill()
        // 裱花奶油
        // 裱花奶油：后半圈先画、前半圈后画，每朵带立体高光
        const bumps = Math.round(lw / (CW * 0.07))
        const order = Array.from({ length: bumps }, (_, i) => i).sort((a, b) => Math.sin((a / bumps) * TAU) - Math.sin((b / bumps) * TAU))
        for (const i of order) {
          const a = (i / bumps) * TAU
          const bx = cx + Math.cos(a) * lw * 0.46
          const by = yt + Math.sin(a) * ry * 0.92
          const br = CW * 0.03
          dot(c, bx, by, br, radial(c, bx - br * 0.35, by - br * 0.4, br * 0.1, br * 1.1, ['#FFFFFF', CREAM, '#E8D2B8']))
          c.save()
          c.strokeStyle = 'rgba(200,170,140,0.5)'
          c.lineWidth = Math.max(1, br * 0.12)
          c.beginPath()
          c.arc(bx, by - br * 0.1, br * 0.55, Math.PI * 1.1, Math.PI * 1.9)
          c.stroke()
          c.restore()
        }
      }
      layer(base, w1, t1, '#F7C9D4', 3)
      layer(base - t1, w2, t2, '#FCE3B0', 7)
      const topY = base - t1 - t2
      // 糖针
      for (let ci = 0; ci < CANDY.length; ci++) {
        c.beginPath()
        for (let i = ci; i < 40; i += CANDY.length) {
          const a = hash(i, 2) * TAU
          const rr2 = Math.sqrt(hash(i, 3)) * 0.8
          const sx = cx + Math.cos(a) * w2 * 0.42 * rr2
          const sy = topY + Math.sin(a) * ry * 0.8 * rr2
          const an = hash(i, 4) * Math.PI
          c.moveTo(sx - Math.cos(an) * CW * 0.012, sy - Math.sin(an) * CW * 0.006)
          c.lineTo(sx + Math.cos(an) * CW * 0.012, sy + Math.sin(an) * CW * 0.006)
        }
        c.strokeStyle = CANDY[ci]
        c.lineWidth = Math.max(1.5, CW * 0.008)
        c.lineCap = 'round'
        c.stroke()
      }
      // 蜡烛
      const tBlow = 3.4
      const ch = CW * 0.22
      const cwid = CW * 0.038
      for (let i = 0; i < n; i++) {
        const q = n === 1 ? 0.5 : i / (n - 1)
        const x = cx - w2 * 0.32 + w2 * 0.64 * q
        const y = topY + Math.sin(q * Math.PI) * ry * 0.35 - ry * 0.1
        const kc = m.k(0.7 + i * 0.08, 0.35, E.outBack)
        if (kc <= 0) continue
        const hh = ch * kc
        const col = CANDY[i % CANDY.length]
        fillRR(c, x - cwid / 2, y - hh, cwid, hh, cwid * 0.2, lin(c, x - cwid / 2, 0, x + cwid / 2, 0, [shade(col, -0.2), shade(col, 0.3), shade(col, -0.2)]))
        // 螺纹
        c.save()
        c.beginPath()
        c.rect(x - cwid / 2, y - hh, cwid, hh)
        c.clip()
        c.strokeStyle = 'rgba(255,255,255,0.6)'
        c.lineWidth = cwid * 0.25
        c.beginPath()
        for (let s = 0; s < 8; s++) {
          const sy = y - hh + s * cwid * 1.4
          c.moveTo(x - cwid, sy + cwid)
          c.lineTo(x + cwid, sy - cwid * 0.2)
        }
        c.stroke()
        c.restore()
        line(c, x, y - hh, x, y - hh - cwid * 0.6, '#3A2A1A', Math.max(1, cwid * 0.15))
        const lit = m.k(1.3 + i * 0.12, 0.25)
        // 风从左往右：每根依次熄灭
        const out = m.k(tBlow + q * 0.6, 0.25)
        if (lit > 0) flame(c, x, y - hh - cwid * 0.5, cwid * 1.45 * lit, m.t, i * 3.1, out)
        if (out >= 1) smoke(c, x, y - hh - cwid * 0.6, cwid, (m.T - tBlow - q * 0.6 - 0.25) / 1.8, i)
      }
      // 风（几条弧形白线从左往右掠过）
      const kw = m.k(tBlow - 0.2, 1.1, E.io2)
      if (kw > 0 && kw < 1) {
        c.save()
        c.strokeStyle = `rgba(255,255,255,${0.7 * Math.sin(kw * Math.PI)})`
        c.lineWidth = Math.max(1.5, u * 0.3)
        c.lineCap = 'round'
        for (let i = 0; i < 3; i++) {
          const wx = lerp(cx - w2, cx + w2, kw) + i * u * 3
          const wy = topY - ch * (1.1 + i * 0.25)
          c.beginPath()
          c.moveTo(wx - u * 10, wy)
          c.quadraticCurveTo(wx - u * 4, wy - u * 2, wx, wy)
          c.stroke()
        }
        c.restore()
      }
      // 祝福
      const kt = m.k(tBlow + 1, 0.6, E.outBack)
      if (kt > 0) {
        const s = m.s('text')
        const ts0 = m.P ? u * 12 : u * 10
        const ts = Math.min(ts0, (ts0 * z.W) / Math.max(1, measure(c, s, { size: ts0, weight: 900, fam: 'round' })))
        const ty = topY - ch - ts * 1.3
        c.save()
        c.translate(w / 2, ty)
        c.scale(kt, kt)
        text(c, s, 0, 0, { size: ts, weight: 900, fam: 'round', color: '#FFFFFF', stroke: acc, sw: ts * 0.12, shadow: rgba(acc, 0.6), blur: ts * 0.3 })
        c.restore()
        text(c, m.s('name'), w / 2, ty + ts * 0.85, { size: ts * 0.34, weight: 800, fam: 'round', color: '#FFFFFF', a: clamp(kt), shadow: HALO, blur: u * 1.5 })
        confettiFall(c, 42, 0, -h * 0.1, w, h * 1.1, m.T - tBlow - 1, u * 1.1, 5, CANDY, clamp(kt))
      }
    }
  }),

  motion({
    id: 'bd-balloon-bunch',
    name: '气球束',
    cat: 'birthday',
    sec: 7,
    build: 2.6,
    note: '一大束氦气气球：七八个糖果色乳胶气球（立体径向高光 + 打结 + 细绳）从画面下方依次飘上来，聚成一束在空中轻轻摇摆，绳子在底部汇成一个蝴蝶结，结上挂一张小吊牌写名字；其中一个金色铝膜心形气球在中间闪光，背景缓缓飘过几颗小气球。生日开场、派对布置、惊喜时刻用',
    params: [P.text('text', '吊牌文字', 'Happy Birthday'), P.text('sub', '小字', 'To 小满'), P.accent('#F5C451')],
    draw(m) {
      const { c, w, h } = m
      const acc = m.col('accent', '#F5C451')
      const kIn = m.k(0, 0.4)
      if (kIn <= 0) return
      const R = m.P ? w * 0.085 : h * 0.075
      const cx = w / 2
      const knotY = m.P ? h * 0.62 : h * 0.72
      const cy = knotY - R * 5.4
      // 背景小气球
      for (let i = 0; i < 5; i++) {
        const p = fract(m.T * 0.06 + hash(i, 1))
        const bx = w * (0.08 + hash(i, 2) * 0.84)
        const by = h * (1.1 - p * 1.3)
        c.save()
        c.globalAlpha = m.A * 0.45 * kIn
        balloon(c, bx, by, R * 0.45, CANDY[i % CANDY.length], Math.sin(m.t + i) * 0.1, R * 1.5, m.t, i)
        c.restore()
      }
      const N = 8
      const pos: Array<[number, number, number]> = []
      for (let i = 0; i < N; i++) {
        const a = -Math.PI / 2 + ((i - (N - 1) / 2) / N) * 2.4
        const ring = i % 2 ? 1 : 0.62
        pos.push([cx + Math.cos(a) * R * 3.1 * ring, cy + Math.sin(a) * R * 2.2 * ring + R * (i % 2 ? 1 : 0.1), i])
      }
      // 先画远的（小圈）再画近的
      pos.sort((a, b) => (a[2] % 2) - (b[2] % 2))
      const knots: Array<[number, number, number]> = []
      for (const [bx0, by0, i] of pos) {
        const kb = m.k(0.1 + i * 0.12, 1.3, E.out3)
        if (kb <= 0) continue
        const sw = Math.sin(m.t * 1.2 + i * 0.9) * R * 0.25
        const bx = bx0 + sw
        const by = lerp(h + R * 3, by0, kb) + Math.sin(m.t * 1.6 + i) * R * 0.1
        const tilt = (bx - cx) / (R * 14) + Math.sin(m.t * 1.2 + i * 0.9) * 0.05
        const col = CANDY[i % CANDY.length]
        const [kx, ky] = balloon(c, bx, by, R * (i % 2 ? 1 : 0.9), col, tilt, 0, m.t, i)
        knots.push([kx, ky, kb])
      }
      // 中间铝膜心形
      const kh = m.k(0.9, 1.2, E.out3)
      const hx = cx + Math.sin(m.t * 1.1) * R * 0.2
      const hy = lerp(h + R * 3, cy + R * 0.6, kh)
      if (kh > 0) {
        const s = R * 1.25
        c.save()
        c.translate(hx, hy)
        c.rotate(Math.sin(m.t * 1.1) * 0.06)
        c.beginPath()
        c.moveTo(0, s * 0.95)
        c.bezierCurveTo(-s * 1.5, -s * 0.1, -s * 0.85, -s * 1.15, 0, -s * 0.45)
        c.bezierCurveTo(s * 0.85, -s * 1.15, s * 1.5, -s * 0.1, 0, s * 0.95)
        c.fillStyle = lin(c, -s, -s, s, s, [shade(acc, 0.5), acc, shade(acc, -0.35), shade(acc, 0.3)])
        c.fill()
        // 铝膜反光：随时间移动的斜光
        const g = fract(m.t * 0.35) * 3 - 1
        c.save()
        c.clip()
        c.globalCompositeOperation = 'lighter'
        c.fillStyle = lin(c, (g - 0.3) * s * 2, -s, (g + 0.3) * s * 2, s, ['rgba(255,255,255,0)', 'rgba(255,255,255,0.6)', 'rgba(255,255,255,0)'])
        c.fillRect(-s * 2, -s * 2, s * 4, s * 4)
        c.restore()
        c.restore()
        knots.push([hx, hy + s * 0.95, kh])
      }
      // 绳子汇到蝴蝶结
      c.save()
      c.strokeStyle = 'rgba(255,255,255,0.8)'
      c.lineWidth = Math.max(1, R * 0.03)
      c.beginPath()
      for (const [kx, ky, kb] of knots) {
        const ex = lerp(kx, cx, kb)
        const ey = lerp(ky + R * 3, knotY, kb)
        c.moveTo(kx, ky)
        c.quadraticCurveTo((kx + ex) / 2 + Math.sin(m.t * 2 + kx) * R * 0.2, (ky + ey) / 2, ex, ey)
      }
      c.stroke()
      c.restore()
      const kt = m.k(1.6, 0.6, E.outBack)
      if (kt > 0) {
        // 蝴蝶结
        const bs = R * 0.55 * kt
        c.beginPath()
        c.moveTo(cx, knotY)
        c.bezierCurveTo(cx - bs * 1.6, knotY - bs, cx - bs * 1.6, knotY + bs, cx, knotY)
        c.bezierCurveTo(cx + bs * 1.6, knotY - bs, cx + bs * 1.6, knotY + bs, cx, knotY)
        c.fillStyle = acc
        c.fill()
        dot(c, cx, knotY, bs * 0.3, shade(acc, -0.2))
        // 吊牌
        const s = m.s('text')
        const fs = R * 0.42
        const tw = measure(c, s, { size: fs, weight: 900, fam: 'script' }) + fs * 2
        const ty = knotY + R * 0.9
        c.save()
        c.translate(cx, knotY)
        c.rotate(Math.sin(m.t * 1.5) * 0.06)
        c.scale(kt, kt)
        line(c, 0, 0, 0, ty - knotY, 'rgba(255,255,255,0.8)', Math.max(1, R * 0.03))
        shadow(c, 'rgba(0,0,0,0.35)', R * 0.3, R * 0.08)
        fillRR(c, -tw / 2, ty - knotY, tw, fs * 3.2, fs * 0.4, CREAM)
        noShadow(c)
        dot(c, 0, ty - knotY + fs * 0.45, fs * 0.18, shade(acc, -0.2))
        text(c, s, 0, ty - knotY + fs * 1.5, { size: fs, weight: 900, fam: 'script', color: '#B8325E' })
        text(c, m.s('sub'), 0, ty - knotY + fs * 2.55, { size: fs * 0.62, weight: 800, fam: 'round', color: '#7A5A44' })
        c.restore()
      }
    }
  }),

  motion({
    id: 'bd-foil-numbers',
    name: '数字铝膜气球',
    cat: 'birthday',
    sec: 7,
    build: 2.4,
    note: '派对用的大号铝膜数字气球：年龄数字（如 1 8）做成鼓鼓的金属气球——粗圆体数字外圈一道深色压边、内部金属渐变、边缘一圈高光描边像充气的褶皱，一道反光带在表面慢慢滑过；两个数字从下方一前一后弹上来、各自轻轻上下浮动摇摆，底下细绳垂到画面外，两侧星星形小铝膜气球陪衬，下方一行手写体祝福。周岁、成人礼、整岁生日、纪念日用',
    params: [P.text('text', '数字', '18'), P.text('sub', '祝福', 'Happy 18th Birthday'), P.pick('tone', '材质', 'gold', [
      ['gold', '香槟金'],
      ['rose', '玫瑰金'],
      ['silver', '银色'],
      ['holo', '镭射']
    ])],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const kIn = m.k(0, 0.4)
      if (kIn <= 0) return
      const TONES: Record<string, string[]> = {
        gold: ['#FFF1C1', '#E8B85A', '#A8742A', '#F6D58A'],
        rose: ['#FFE1DA', '#E8A091', '#B0625A', '#F5C1B4'],
        silver: ['#FFFFFF', '#C7CCD6', '#7D8594', '#E5E8EE'],
        holo: ['#E0F7FF', '#B69CFF', '#FF9CCB', '#9CF5E0']
      }
      const tone = TONES[m.s('tone')] ?? TONES.gold
      const digits = Array.from(m.s('text')).filter((ch) => ch.trim()).slice(0, 3)
      const n = Math.max(1, digits.length)
      const S0 = m.P ? w * 0.5 : h * 0.5
      const S = Math.min(S0, (z.W * 0.85) / (n * 0.68))
      const cy = m.P ? h * 0.4 : h * 0.45
      const gapX = S * 0.66
      const foil = (ch: string, x: number, y: number, rot: number, seed: number): void => {
        c.save()
        c.translate(x, y)
        c.rotate(rot)
        // 外压边
        text(c, ch, 0, 0, { size: S, weight: 900, fam: 'round', color: tone[2], stroke: tone[2], sw: S * 0.13 })
        // 金属主体
        text(c, ch, 0, 0, { size: S, weight: 900, fam: 'round', color: lin(c, -S * 0.4, -S * 0.5, S * 0.4, S * 0.5, [tone[0], tone[1], tone[2], tone[3], tone[1]]), stroke: tone[1], sw: S * 0.07 })
        // 充气高光：细白描边，向左上偏一点
        c.save()
        c.translate(-S * 0.012, -S * 0.015)
        text(c, ch, 0, 0, { size: S * 0.96, weight: 900, fam: 'round', color: 'rgba(0,0,0,0)', stroke: 'rgba(255,255,255,0.55)', sw: S * 0.012 })
        c.restore()
        // 反光带
        const g = fract(m.t * 0.25 + seed * 0.37) * 2.4 - 1.2
        c.save()
        c.globalCompositeOperation = 'lighter'
        text(c, ch, 0, 0, { size: S, weight: 900, fam: 'round', color: lin(c, (g - 0.25) * S, -S * 0.5, (g + 0.1) * S, S * 0.5, ['rgba(255,255,255,0)', 'rgba(255,255,255,0.5)', 'rgba(255,255,255,0)']) })
        c.restore()
        c.restore()
      }
      // 星星小气球
      const starB = (x: number, y: number, r: number, rot: number): void => {
        c.save()
        c.translate(x, y)
        c.rotate(rot)
        c.beginPath()
        for (let i = 0; i < 10; i++) {
          const a = -Math.PI / 2 + (i * Math.PI) / 5
          const rr2 = i % 2 ? r * 0.5 : r
          if (i) c.lineTo(Math.cos(a) * rr2, Math.sin(a) * rr2)
          else c.moveTo(Math.cos(a) * rr2, Math.sin(a) * rr2)
        }
        c.closePath()
        c.lineJoin = 'round'
        c.strokeStyle = tone[2]
        c.lineWidth = r * 0.16
        c.stroke()
        c.fillStyle = lin(c, -r, -r, r, r, [tone[0], tone[1], tone[3]])
        c.fill()
        c.restore()
      }
      const ks = m.k(0.9, 1, E.out3)
      if (ks > 0) {
        const sy = cy - S * 0.15
        for (const [sx, sd, sz] of [
          [w / 2 - gapX * n * 0.5 - S * 0.25, -1, 0.17],
          [w / 2 + gapX * n * 0.5 + S * 0.25, 1, 0.14]
        ] as Array<[number, number, number]>) {
          const by = lerp(h + S * 0.3, sy + sd * S * 0.1, ks) + Math.sin(m.t * 1.4 + sd) * S * 0.03
          line(c, sx, by + S * sz, sx + Math.sin(m.t + sd) * S * 0.04, h, 'rgba(255,255,255,0.6)', Math.max(1, u * 0.15))
          starB(sx, by, S * sz, Math.sin(m.t * 0.9 + sd) * 0.15)
        }
      }
      digits.forEach((ch, i) => {
        const kd = m.k(0.1 + i * 0.25, 1, E.outBack)
        if (kd <= 0) return
        const x = w / 2 + (i - (n - 1) / 2) * gapX
        const y = lerp(h + S * 0.6, cy, kd) + Math.sin(m.t * 1.3 + i * 1.7) * S * 0.025
        const rot = Math.sin(m.t * 1.1 + i * 2.1) * 0.035 + (i - (n - 1) / 2) * 0.05
        // 绳
        line(c, x, y + S * 0.48, x + Math.sin(m.t + i) * S * 0.05, h, 'rgba(255,255,255,0.6)', Math.max(1, u * 0.15))
        shadow(c, 'rgba(0,0,0,0.35)', S * 0.06, S * 0.03)
        foil(ch, x, y, rot, i)
        noShadow(c)
      })
      const kt = m.k(1.4, 0.7, E.out3)
      text(c, m.s('sub'), w / 2, cy + S * 0.7, { size: m.P ? u * 6 : u * 5, weight: 700, fam: 'script', color: '#FFFFFF', a: kt, shadow: HALO, blur: u * 1.5, maxW: z.W })
    }
  }),

  motion({
    id: 'bd-bunting-title',
    name: '三角彩旗',
    cat: 'birthday',
    sec: 7,
    build: 2.6,
    note: '派对三角彩旗挂字：一根细麻绳从左上到右上垂成弧线，一面面三角彩旗（糖果色 + 波点 / 条纹 / 纯色三种花纹、布料下摆的软阴影）沿绳子依次「啪」地挂上去，每面旗上印一个字母拼成 HAPPY BIRTHDAY（太长自动分两串），挂上后整串随风轻轻摆动；彩旗下方大号手写体名字浮现。生日派对片头、聚会布置、儿童生日用',
    params: [P.text('text', '旗上字（空格分串）', 'HAPPY BIRTHDAY'), P.text('name', '名字', 'Little Sun'), P.accent('#FF5C8A')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#FF5C8A')
      const kIn = m.k(0, 0.6, E.out3)
      if (kIn <= 0) return
      const words = m.s('text').trim().split(/\s+/).filter(Boolean).slice(0, 3)
      const rows = m.P || words.join('').length > 12 ? words : [words.join(' ')]
      const fw0 = m.P ? z.W / 6.2 : z.W / 13
      let gi = 0
      rows.forEach((row, ri) => {
        const chars = Array.from(row)
        const n = chars.length
        const fw = Math.min(fw0, (z.W * 0.95) / Math.max(1, n))
        const fh = fw * 1.25
        const span = fw * n
        const x0 = w / 2 - span / 2 - fw * 0.6
        const x1 = w / 2 + span / 2 + fw * 0.6
        const yA = (m.P ? h * 0.14 : h * 0.12) + ri * fh * 1.7
        const sag = fw * 0.9
        const kr = m.k(ri * 0.3, 0.6, E.out3)
        const ropeY = (x: number): number => {
          const q = (x - x0) / (x1 - x0)
          return yA + Math.sin(q * Math.PI) * sag
        }
        // 绳
        c.save()
        c.strokeStyle = rgba('#E8D9C0', kr)
        c.lineWidth = Math.max(1.5, u * 0.25)
        c.beginPath()
        for (let i = 0; i <= 30; i++) {
          const x = lerp(x0, x0 + (x1 - x0) * kr, i / 30)
          if (i) c.lineTo(x, ropeY(x))
          else c.moveTo(x, ropeY(x))
        }
        c.stroke()
        c.restore()
        chars.forEach((ch, i) => {
          const g = gi++
          if (ch === ' ') return
          const kf = m.k(0.4 + g * 0.09, 0.45, E.outBack)
          if (kf <= 0) return
          const xc = w / 2 - span / 2 + fw * (i + 0.5)
          const xl = xc - fw * 0.46
          const xr = xc + fw * 0.46
          const yl = ropeY(xl)
          const yr = ropeY(xr)
          const sw = Math.sin(m.t * 1.8 + i * 0.7) * 0.06
          const col = CANDY[g % CANDY.length]
          c.save()
          c.translate(xc, (yl + yr) / 2)
          c.rotate(Math.atan2(yr - yl, xr - xl) + sw)
          c.scale(1, clamp(kf))
          const tipY = fh * (0.95 + Math.sin(m.t * 2.2 + i) * 0.02)
          c.beginPath()
          c.moveTo(-fw * 0.46, 0)
          c.lineTo(fw * 0.46, 0)
          c.quadraticCurveTo(fw * 0.12, tipY * 0.6, 0, tipY)
          c.quadraticCurveTo(-fw * 0.12, tipY * 0.6, -fw * 0.46, 0)
          c.closePath()
          shadow(c, 'rgba(0,0,0,0.3)', fw * 0.15, fw * 0.06)
          c.fillStyle = lin(c, -fw / 2, 0, fw / 2, 0, [shade(col, -0.1), shade(col, 0.15), shade(col, -0.15)])
          c.fill()
          noShadow(c)
          // 花纹
          c.save()
          c.clip()
          const pat = g % 3
          if (pat === 0) {
            c.beginPath()
            for (let py = fw * 0.12; py < tipY; py += fw * 0.2)
              for (let px = -fw * 0.5 + ((py / (fw * 0.2)) % 2) * fw * 0.1; px < fw * 0.5; px += fw * 0.2) {
                c.moveTo(px + fw * 0.035, py)
                c.arc(px, py, fw * 0.035, 0, TAU)
              }
            c.fillStyle = 'rgba(255,255,255,0.45)'
            c.fill()
          } else if (pat === 1) {
            c.beginPath()
            for (let px = -fw; px < fw; px += fw * 0.18) {
              c.moveTo(px, 0)
              c.lineTo(px + tipY * 0.5, tipY)
            }
            c.strokeStyle = 'rgba(255,255,255,0.3)'
            c.lineWidth = fw * 0.06
            c.stroke()
          }
          // 布料下摆阴影
          c.fillStyle = lin(c, 0, 0, 0, tipY, ['rgba(0,0,0,0)', 'rgba(0,0,0,0.18)'])
          c.fillRect(-fw, 0, fw * 2, tipY)
          c.restore()
          // 顶边折口
          fillRR(c, -fw * 0.48, -fw * 0.04, fw * 0.96, fw * 0.1, fw * 0.03, shade(col, -0.25))
          text(c, ch, 0, tipY * 0.38, { size: fw * 0.48, weight: 900, fam: 'round', color: '#FFFFFF', stroke: 'rgba(0,0,0,0.18)', sw: fw * 0.04 })
          c.restore()
        })
        gi++
      })
      const totalRows = rows.length
      const kt = m.k(0.6 + gi * 0.09, 0.8, E.out3)
      const fwL = Math.min(fw0, (z.W * 0.95) / Math.max(1, Array.from(rows[totalRows - 1] ?? '').length))
      const ny = (m.P ? h * 0.14 : h * 0.12) + totalRows * fwL * 1.25 * 1.7 + fwL * 1.2
      const ns = m.P ? u * 11 : u * 9
      text(c, m.s('name'), w / 2, ny + (1 - kt) * u * 3, { size: ns, weight: 700, fam: 'script', color: '#FFFFFF', a: kt, stroke: acc, sw: ns * 0.05, shadow: rgba(acc, 0.5), blur: ns * 0.3, maxW: z.W })
    }
  }),

  motion({
    id: 'bd-gift-unwrap',
    name: '拆礼物',
    cat: 'birthday',
    sec: 7,
    build: 3.4,
    note: '拆生日礼物：一个方正的礼盒（盒身带斜条纹包装纸、正面和顶面有透视、十字丝带 + 顶上一个大蝴蝶结）从上方落下弹两下，随后蝴蝶结的两条丝带尾巴往两边松开滑落，盒盖「砰」地弹飞旋转出画，盒子里射出一束金色光柱和一圈星光碎屑，礼物文字从盒口缓缓升起。拆礼物环节、惊喜揭晓、送福利 / 抽奖结果用',
    params: [P.text('text', '礼物文字', '一份超大的惊喜'), P.text('sub', '小字', 'Surprise!'), P.accent('#FF5C8A')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#FF5C8A')
      const rib = '#F5C451'
      const kd = m.k(0, 0.8, E.outBack)
      if (kd <= 0) return
      const B = m.P ? w * 0.42 : h * 0.4
      const cx = w / 2
      const floor = m.P ? h * 0.66 : h * 0.78
      const bh = B * 0.8
      const dep = B * 0.22
      const tOpen = 2
      const shake = m.T > 1.2 && m.T < tOpen ? Math.sin(m.T * 40) * B * 0.012 * ((m.T - 1.2) / 0.8) : 0
      const y0 = lerp(-B * 1.5, floor - bh, kd)
      const x0 = cx - B / 2 + shake
      // 盒身正面
      shadow(c, 'rgba(0,0,0,0.45)', B * 0.1, B * 0.04)
      fillRR(c, x0, y0, B, bh, B * 0.02, lin(c, x0, 0, x0 + B, 0, [shade(acc, -0.2), acc, shade(acc, -0.1)]))
      noShadow(c)
      c.save()
      c.beginPath()
      c.rect(x0, y0, B, bh)
      c.clip()
      c.beginPath()
      for (let sx = x0 - bh; sx < x0 + B; sx += B * 0.12) {
        c.moveTo(sx, y0 + bh)
        c.lineTo(sx + bh, y0)
      }
      c.strokeStyle = 'rgba(255,255,255,0.18)'
      c.lineWidth = B * 0.035
      c.stroke()
      c.fillStyle = lin(c, 0, y0, 0, y0 + bh, ['rgba(0,0,0,0)', 'rgba(0,0,0,0.25)'])
      c.fillRect(x0, y0, B, bh)
      c.restore()
      // 竖丝带
      fillRR(c, cx - B * 0.07 + shake, y0, B * 0.14, bh, 0, lin(c, cx - B * 0.07, 0, cx + B * 0.07, 0, [shade(rib, -0.2), shade(rib, 0.3), shade(rib, -0.2)]))
      // 盒内光
      const ko = m.k(tOpen, 0.6, E.out3)
      if (ko > 0) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        c.beginPath()
        c.moveTo(x0 + B * 0.05, y0)
        c.lineTo(x0 + B * 0.95, y0)
        c.lineTo(x0 + B * 1.4, y0 - h)
        c.lineTo(x0 - B * 0.4, y0 - h)
        c.closePath()
        c.fillStyle = lin(c, 0, y0, 0, y0 - h * 0.6, [rgba('#FFE7A0', 0.6 * ko), rgba('#FFE7A0', 0.12 * ko), 'rgba(0,0,0,0)'])
        c.fill()
        glow(c, cx, y0, B * 0.8, '#FFE7A0', 0.7 * ko)
        // 星屑
        c.beginPath()
        for (let i = 0; i < 46; i++) {
          const p = fract((m.T - tOpen) * (0.25 + hash(i, 1) * 0.3) + hash(i, 2) * 0.6)
          const a = -Math.PI / 2 + (hash(i, 3) - 0.5) * 1.6
          const r = p * B * 1.6
          const px = cx + Math.cos(a) * r
          const py = y0 + Math.sin(a) * r
          const s = B * 0.012 * (1 - p)
          c.moveTo(px, py - s * 2)
          c.lineTo(px + s * 0.5, py)
          c.lineTo(px, py + s * 2)
          c.lineTo(px - s * 0.5, py)
          c.closePath()
          c.moveTo(px - s * 2, py)
          c.lineTo(px, py + s * 0.5)
          c.lineTo(px + s * 2, py)
          c.lineTo(px, py - s * 0.5)
          c.closePath()
        }
        c.fillStyle = rgba('#FFF4C7', ko)
        c.fill()
        c.restore()
      }
      // 盒盖 + 蝴蝶结
      const kl = m.k(tOpen, 0.9, E.out2)
      const lidX = cx + shake + kl * B * 1.2
      const lidY = y0 - dep * 0.3 - Math.sin(kl * Math.PI * 0.8) * B * 0.9 - kl * B * 0.2
      const lidR = kl * 2.2
      const bowLoose = m.k(1.5, 0.5, E.out2)
      if (kl < 1) {
        c.save()
        c.translate(lidX, lidY)
        c.rotate(lidR)
        c.globalAlpha = m.A * (1 - clamp((kl - 0.7) / 0.3))
        const lw = B * 1.08
        shadow(c, 'rgba(0,0,0,0.4)', B * 0.06, B * 0.02)
        fillRR(c, -lw / 2, -dep * 0.6, lw, dep, B * 0.02, lin(c, 0, -dep, 0, dep, [shade(acc, 0.15), shade(acc, -0.25)]))
        noShadow(c)
        fillRR(c, -B * 0.075, -dep * 0.6, B * 0.15, dep, 0, rib)
        // 蝴蝶结：两个环 + 两条尾巴（松开时尾巴下垂并张开）
        const bw = B * 0.3
        c.fillStyle = lin(c, -bw, -bw, bw, bw, [shade(rib, 0.3), rib, shade(rib, -0.25)])
        for (const sd of [-1, 1]) {
          c.beginPath()
          c.moveTo(0, -dep * 0.6)
          c.bezierCurveTo(sd * bw * 1.1, -dep * 0.6 - bw * 0.9, sd * bw * 1.3, -dep * 0.6 + bw * 0.1, 0, -dep * 0.6)
          c.fill()
          c.beginPath()
          const tx = sd * bw * (0.4 + bowLoose * 0.5)
          const ty = -dep * 0.6 + bw * (0.5 + bowLoose * 0.6)
          c.moveTo(0, -dep * 0.6)
          c.lineTo(tx + sd * bw * 0.1, ty)
          c.lineTo(tx - sd * bw * 0.05, ty - bw * 0.12)
          c.lineTo(sd * bw * 0.12, -dep * 0.6)
          c.closePath()
          c.fill()
        }
        dot(c, 0, -dep * 0.6, bw * 0.18, shade(rib, -0.15))
        c.restore()
      }
      // 礼物文字
      const kt = m.k(tOpen + 0.4, 0.8, E.out3)
      if (kt > 0) {
        const s = m.s('text')
        const ts0 = m.P ? u * 8 : u * 7
        const ts = Math.min(ts0, (ts0 * z.W) / Math.max(1, measure(c, s, { size: ts0, weight: 900, fam: 'round' })))
        const ty = y0 - B * 0.35 - kt * B * 0.25
        text(c, m.s('sub'), w / 2, ty - ts * 1, { size: ts * 0.55, weight: 700, fam: 'script', color: '#FFF4C7', a: kt, shadow: HALO, blur: u * 1.5 })
        text(c, s, w / 2, ty, { size: ts, weight: 900, fam: 'round', color: '#FFFFFF', a: kt, stroke: shade(acc, -0.2), sw: ts * 0.1, shadow: rgba('#FFB020', 0.6), blur: ts * 0.3 })
      }
    }
  }),

  motion({
    id: 'bd-popper',
    name: '礼花筒',
    cat: 'birthday',
    sec: 6,
    build: 2.2,
    note: '派对礼花筒发射：画面左下和右下各一个彩色条纹锥形礼花筒（金属箔尾端 + 拉绳）斜着冒出来，倒数一下后「嘭」地同时发射——筒身后坐一下，筒口喷出一团白烟、几十条卷曲的彩带（螺旋弹簧形状、边飞边舒展）和大量彩纸片沿抛物线飞向画面中上方，再慢慢飘落；发射瞬间中间大字「生日快乐」冲出来。惊喜时刻、派对开场、庆祝高潮用',
    params: [P.text('text', '大字', '生日快乐'), P.text('sub', '小字', 'PARTY TIME'), P.accent('#7C4DFF')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#7C4DFF')
      const kIn = m.k(0, 0.5, E.outBack)
      if (kIn <= 0) return
      const tF = 1
      const fired = m.T >= tF
      const L = m.P ? w * 0.26 : h * 0.3
      const guns: Array<[number, number, number]> = [
        [w * 0.12, h * (m.P ? 0.86 : 0.92), -0.9],
        [w * 0.88, h * (m.P ? 0.86 : 0.92), -Math.PI + 0.9]
      ]
      // 彩带与纸屑（发射后）
      const ft = m.T - tF
      if (fired) {
        guns.forEach(([gx, gy, ga], gi) => {
          const mx = gx + Math.cos(ga) * L
          const my = gy + Math.sin(ga) * L
          // 彩带：螺旋曲线
          for (let i = 0; i < 9; i++) {
            const sp = 0.8 + hash(i + gi * 9, 1) * 0.5
            const a = ga + (hash(i + gi * 9, 2) - 0.5) * 0.9
            const v = h * (0.9 + hash(i + gi * 9, 3) * 0.5) * sp
            const tt = Math.min(ft, 3)
            const drag = 1 - Math.exp(-tt * 1.6)
            const hx = mx + Math.cos(a) * v * drag * 0.7
            const hy = my + Math.sin(a) * v * drag * 0.7 + h * 0.06 * tt * tt
            const len = h * 0.12 * clamp(ft * 2)
            const col = CANDY[(i + gi) % CANDY.length]
            c.save()
            c.strokeStyle = col
            c.lineWidth = Math.max(1.5, u * 0.35)
            c.lineCap = 'round'
            c.beginPath()
            for (let s = 0; s <= 24; s++) {
              const q = s / 24
              const bx = hx - Math.cos(a) * len * q
              const by = hy - Math.sin(a) * len * q - h * 0.03 * q
              const coil = Math.sin(q * 18 + ft * 6 + i) * u * 1.2 * (1 - drag * 0.5)
              const px = bx + -Math.sin(a) * coil
              const py = by + Math.cos(a) * coil
              if (s) c.lineTo(px, py)
              else c.moveTo(px, py)
            }
            c.stroke()
            c.restore()
          }
          // 白烟
          const ks = clamp(ft / 1.2)
          if (ks < 1) {
            c.save()
            c.beginPath()
            for (let i = 0; i < 6; i++) {
              const r = L * (0.15 + ks * 0.35) * (0.6 + hash(i, gi) * 0.6)
              const px = mx + Math.cos(ga + (i - 2.5) * 0.3) * L * ks * 0.4
              const py = my + Math.sin(ga + (i - 2.5) * 0.3) * L * ks * 0.4
              c.moveTo(px + r, py)
              c.arc(px, py, r, 0, TAU)
            }
            c.fillStyle = `rgba(255,255,255,${0.45 * (1 - ks)})`
            c.fill()
            c.restore()
          }
        })
        // 纸屑：先喷上去再飘落
        for (let ci = 0; ci < CANDY.length; ci++) {
          c.beginPath()
          for (let i = ci; i < 120; i += CANDY.length) {
            const gi = i % 2
            const [gx, gy, ga] = guns[gi]
            const a = ga + (hash(i, 7) - 0.5) * 1.1
            const v = h * (0.7 + hash(i, 8) * 0.7)
            const drag = 1 - Math.exp(-ft * 2.2)
            const px = gx + Math.cos(ga) * L + Math.cos(a) * v * drag * 0.55 + Math.sin(ft * 3 + i) * u * 1.5 * drag
            const py = gy + Math.sin(ga) * L + Math.sin(a) * v * drag * 0.55 + h * 0.05 * ft * ft
            const s = u * (0.5 + hash(i, 9) * 0.6)
            const rot = ft * (3 + hash(i, 10) * 5) + i
            const fl = Math.max(0.2, Math.abs(Math.cos(rot)))
            c.moveTo(px - s * Math.cos(rot), py - s * fl * Math.sin(rot))
            c.lineTo(px + s * Math.cos(rot) * 0.4, py - s * fl)
            c.lineTo(px + s * Math.cos(rot), py + s * fl * Math.sin(rot))
            c.lineTo(px - s * Math.cos(rot) * 0.4, py + s * fl)
            c.closePath()
          }
          c.fillStyle = CANDY[ci]
          c.fill()
        }
      }
      // 礼花筒
      guns.forEach(([gx, gy, ga], gi) => {
        const recoil = fired ? Math.exp(-ft * 8) * Math.sin(ft * 30) * L * 0.06 : 0
        const shake = !fired && m.T > 0.6 ? Math.sin(m.T * 50) * L * 0.01 : 0
        c.save()
        c.translate(gx - Math.cos(ga) * recoil + shake, gy - Math.sin(ga) * recoil + (1 - clamp(kIn)) * L)
        c.rotate(ga)
        const r1 = L * 0.06
        const r2 = L * 0.2
        c.beginPath()
        c.moveTo(0, -r1)
        c.lineTo(L, -r2)
        c.lineTo(L, r2)
        c.lineTo(0, r1)
        c.closePath()
        shadow(c, 'rgba(0,0,0,0.4)', L * 0.08, L * 0.03)
        c.fillStyle = lin(c, 0, -r2, 0, r2, [shade(gi ? acc : '#FF5C8A', 0.3), gi ? acc : '#FF5C8A', shade(gi ? acc : '#FF5C8A', -0.35)])
        c.fill()
        noShadow(c)
        c.save()
        c.clip()
        c.beginPath()
        for (let s = -1; s < 6; s++) {
          const sx = (s / 5) * L
          c.moveTo(sx, -r2)
          c.lineTo(sx + L * 0.12, r2)
          c.lineTo(sx + L * 0.2, r2)
          c.lineTo(sx + L * 0.08, -r2)
          c.closePath()
        }
        c.fillStyle = 'rgba(255,255,255,0.35)'
        c.fill()
        c.restore()
        // 金属箔尾 + 筒口
        fillRR(c, -L * 0.06, -r1 * 1.2, L * 0.08, r1 * 2.4, L * 0.01, lin(c, 0, -r1, 0, r1, ['#FFF1C1', '#B8862F', '#F6D58A']))
        c.beginPath()
        c.ellipse(L, 0, r2 * 0.25, r2, 0, 0, TAU)
        c.fillStyle = fired ? '#2A1A3A' : '#F5C451'
        c.fill()
        // 拉绳
        c.strokeStyle = '#FFFFFF'
        c.lineWidth = Math.max(1, L * 0.012)
        c.beginPath()
        c.moveTo(-L * 0.06, 0)
        c.quadraticCurveTo(-L * 0.2, L * 0.1 * (fired ? 0.2 : 1), -L * 0.28, fired ? L * 0.02 : L * 0.12)
        c.stroke()
        c.restore()
      })
      // 大字
      const kt = m.k(tF + 0.05, 0.5, E.outBack)
      if (kt > 0) {
        const s = m.s('text')
        const ts0 = m.P ? u * 14 : u * 12
        const ts = Math.min(ts0, (ts0 * z.W * 0.9) / Math.max(1, measure(c, s, { size: ts0, weight: 900, fam: 'round' })))
        const ty = m.P ? h * 0.42 : h * 0.44
        c.save()
        c.translate(w / 2, ty)
        c.scale(kt, kt)
        c.rotate((1 - clamp(kt)) * -0.3)
        text(c, s, 0, 0, { size: ts, weight: 900, fam: 'round', color: '#FFFFFF', stroke: acc, sw: ts * 0.14, shadow: rgba(acc, 0.7), blur: ts * 0.3 })
        c.restore()
        text(c, m.s('sub'), w / 2, ty + ts * 0.85, { size: ts * 0.24, weight: 900, fam: 'en', color: '#FFFFFF', a: clamp(kt), ls: ts * 0.08, shadow: HALO, blur: u * 1.5 })
      }
    }
  }),

  motion({
    id: 'bd-wish-star',
    name: '流星许愿',
    cat: 'birthday',
    sec: 8,
    build: 3.6,
    note: '对着流星许生日愿望：画面上半部慢慢压成深蓝紫夜空，零星小星星一闪一闪，一颗明亮的流星从右上划过左下（头部发白光、拖着渐隐的长尾和散落的星尘），划过的轨迹上留下一串小星星，接着「闭上眼睛 许个愿吧」的手写字逐字浮现，最后愿望内容在星光里淡入。生日许愿、心愿时刻、温柔感性的祝福段落用',
    params: [P.text('text', '引导语', '闭上眼睛，许个愿吧'), P.text('sub', '愿望', '愿你被这个世界温柔以待'), P.accent('#B69CFF')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#B69CFF')
      const kIn = m.k(0, 1, E.out2)
      if (kIn <= 0) return
      const skyH = m.P ? h * 0.62 : h * 0.72
      c.fillStyle = lin(c, 0, 0, 0, skyH, [rgba('#0B0B2A', 0.88 * kIn), rgba('#2A1F5C', 0.6 * kIn), 'rgba(42,31,92,0)'])
      c.fillRect(0, 0, w, skyH)
      // 背景小星
      c.beginPath()
      for (let i = 0; i < 70; i++) {
        const sx = hash(i, 1) * w
        const sy = hash(i, 2) * skyH * 0.85
        const tw = 0.4 + 0.6 * Math.abs(Math.sin(m.t * (1 + hash(i, 3) * 2) + i))
        const r = u * (0.12 + hash(i, 4) * 0.25) * tw
        c.moveTo(sx + r, sy)
        c.arc(sx, sy, r, 0, TAU)
      }
      c.fillStyle = rgba('#FFFFFF', 0.85 * kIn)
      c.fill()
      // 流星
      const tS = 0.9
      const kS = m.k(tS, 1.1, E.in3)
      const ax = w * 0.92
      const ay = skyH * 0.08
      const bx = w * 0.18
      const by = skyH * 0.55
      const hx = lerp(ax, bx, kS)
      const hy = lerp(ay, by, kS)
      if (kS > 0 && kS < 1) {
        const tl = Math.min(kS, 0.45)
        const tx = lerp(ax, bx, kS - tl)
        const ty = lerp(ay, by, kS - tl)
        c.save()
        c.globalCompositeOperation = 'lighter'
        c.strokeStyle = lin(c, tx, ty, hx, hy, ['rgba(255,255,255,0)', rgba(acc, 0.5), 'rgba(255,255,255,0.95)'])
        c.lineWidth = u * 0.7
        c.lineCap = 'round'
        c.beginPath()
        c.moveTo(tx, ty)
        c.lineTo(hx, hy)
        c.stroke()
        glow(c, hx, hy, u * 6, '#FFFFFF', 0.9)
        glow(c, hx, hy, u * 14, acc, 0.4)
        c.restore()
      }
      // 轨迹上的星尘（流星过后留下，慢慢闪）
      if (kS > 0) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        c.beginPath()
        for (let i = 0; i < 26; i++) {
          const q = hash(i, 11)
          if (q > kS) continue
          const age = (kS - q) * 1.1 + Math.max(0, m.T - tS - 1.1)
          const px = lerp(ax, bx, q) + (hash(i, 12) - 0.5) * u * 4 + age * u * 0.5
          const py = lerp(ay, by, q) + (hash(i, 13) - 0.5) * u * 4 + age * u * 1.2
          const tw = 0.5 + 0.5 * Math.sin(m.t * 5 + i)
          const r = u * (0.6 + hash(i, 14) * 0.8) * tw * Math.max(0.25, 1 - age * 0.15)
          c.moveTo(px, py - r)
          c.quadraticCurveTo(px, py, px + r, py)
          c.quadraticCurveTo(px, py, px, py + r)
          c.quadraticCurveTo(px, py, px - r, py)
          c.quadraticCurveTo(px, py, px, py - r)
        }
        c.fillStyle = rgba('#FFF6D8', 0.9)
        c.fill()
        c.restore()
      }
      // 引导语逐字
      const s = m.s('text')
      const chars = Array.from(s)
      const ts0 = m.P ? u * 7.5 : u * 6.5
      const ts = Math.min(ts0, (ts0 * z.W) / Math.max(1, measure(c, s, { size: ts0, weight: 700, fam: 'hand' })))
      const ty = m.P ? skyH * 0.72 : skyH * 0.7
      const tw = measure(c, s, { size: ts, weight: 700, fam: 'hand' })
      let x = w / 2 - tw / 2
      chars.forEach((ch, i) => {
        const kc = m.k(2.1 + i * 0.09, 0.5, E.out3)
        const cw = measure(c, ch, { size: ts, weight: 700, fam: 'hand' })
        if (kc > 0) text(c, ch, x + cw / 2, ty + (1 - kc) * ts * 0.3, { size: ts, weight: 700, fam: 'hand', color: '#FFFFFF', a: kc, shadow: rgba(acc, 0.8), blur: ts * 0.35 })
        x += cw
      })
      const kw = m.k(2.4 + chars.length * 0.09, 0.9, E.out3)
      text(c, m.s('sub'), w / 2, ty + ts * 1.3, { size: ts * 0.55, weight: 700, fam: 'round', color: rgba('#FFF6D8', 1), a: kw, shadow: HALO, blur: u * 1.5, ls: ts * 0.04, maxW: z.W })
    }
  }),

  motion({
    id: 'bd-greeting-card',
    name: '生日贺卡',
    cat: 'birthday',
    sec: 9,
    build: 4.2,
    note: '立体翻开的生日贺卡：一张对折贺卡飞进画面，封面是烫金「Happy Birthday」+ 彩色气球插画，随后封面绕书脊向左翻开（有透视压缩和翻页阴影），露出内页：左页一个立体弹出的小蛋糕（打开时从纸面竖起来），右页是手写体祝福一行行写出来、末尾署名，翻开瞬间撒出一小把金色亮片。走心祝福、给家人朋友的话、生日 vlog 结尾用',
    params: [P.text('text', '内页祝福', '亲爱的小满：\n十八岁快乐！\n愿你永远热泪盈眶，\n也永远勇敢明亮。'), P.text('sign', '署名', '—— 爱你的妈妈'), P.text('cover', '封面字', 'Happy Birthday'), P.accent('#FF5C8A')],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', '#FF5C8A')
      const kIn = m.k(0, 0.8, E.out3)
      if (kIn <= 0) return
      const CH = m.P ? w * 0.62 : h * 0.6
      const CW = CH * 0.72
      const cx = w / 2
      const cy = (m.P ? h * 0.45 : h * 0.5) + (1 - kIn) * h * 0.5
      const tO = 1.3
      const ko = m.k(tO, 1, E.io3)
      const rot = (1 - kIn) * 0.3
      c.save()
      c.translate(cx, cy)
      c.rotate(rot)
      c.translate(-cx, -cy)
      const top = cy - CH / 2
      // 书脊 x：合上时卡片居中（书脊在卡片左边缘 cx - CW/2），打开后书脊移到画面中心 cx
      const bxS = lerp(cx - CW / 2, cx, ko)
      // 右页（内页）
      shadow(c, 'rgba(0,0,0,0.45)', CW * 0.08, CW * 0.03)
      c.fillStyle = '#FFFBF4'
      c.fillRect(bxS, top, CW, CH)
      noShadow(c)
      // 内页文字（打开一半后开始写）
      const lines = m.s('text').split(/\n/).filter((x) => x.trim()).slice(0, 6)
      const fs = CW * 0.085
      const tw0 = 2.2
      let idx = 0
      const total = lines.reduce((s, l) => s + Array.from(l).length, 0)
      const cps = Math.max(8, total / 2.6)
      const shown = Math.max(0, (m.T - tw0) * cps)
      lines.forEach((ln, i) => {
        const chars = Array.from(ln)
        const n = Math.max(0, Math.min(chars.length, Math.floor(shown - idx)))
        idx += chars.length
        if (n <= 0) return
        text(c, chars.slice(0, n).join(''), bxS + CW * 0.1, top + CH * 0.2 + i * fs * 1.7, { size: fs, weight: 700, fam: 'hand', color: '#5A3A2E', align: 'left', maxW: CW * 0.82 })
      })
      const ksg = m.k(tw0 + total / cps + 0.2, 0.6)
      text(c, m.s('sign'), bxS + CW * 0.9, top + CH * 0.86, { size: fs * 0.9, weight: 700, fam: 'hand', color: acc, align: 'right', a: ksg })
      // 左页（打开后可见）：立体弹出蛋糕
      // 封面翻过 90° 后，它的背面就是左页（宽度 = -cos 投影）
      if (ko > 0.5) {
        const lw = CW * Math.max(0.01, -Math.cos(ko * Math.PI))
        c.fillStyle = '#FFF4E6'
        c.fillRect(bxS - lw, top, lw, CH)
        c.fillStyle = lin(c, bxS - lw * 0.2, 0, bxS, 0, ['rgba(0,0,0,0)', 'rgba(0,0,0,0.12)'])
        c.fillRect(bxS - lw * 0.2, top, lw * 0.2, CH)
        const pk = m.k(tO + 0.6, 0.6, E.outBack)
        if (pk > 0) {
          const ccx = bxS - lw / 2
          const cby = top + CH * 0.72
          const cw2 = lw * 0.6
          const chh = CH * 0.32 * pk
          // 纸片蛋糕（竖起的高度随 pk 增长）
          fillRR(c, ccx - cw2 / 2, cby - chh * 0.5, cw2, chh * 0.5, cw2 * 0.04, '#F7C9D4')
          fillRR(c, ccx - cw2 * 0.36, cby - chh * 0.88, cw2 * 0.72, chh * 0.38, cw2 * 0.04, '#FCE3B0')
          c.beginPath()
          for (let i = 0; i < 7; i++) {
            const bx2 = ccx - cw2 / 2 + (cw2 / 6) * i
            c.moveTo(bx2 + cw2 * 0.05, cby - chh * 0.5)
            c.arc(bx2, cby - chh * 0.5, cw2 * 0.05, 0, TAU)
          }
          c.fillStyle = '#FFFFFF'
          c.fill()
          fillRR(c, ccx - cw2 * 0.02, cby - chh * 1.12, cw2 * 0.04, chh * 0.24, cw2 * 0.01, acc)
          flame(c, ccx, cby - chh * 1.12, cw2 * 0.05 * pk, m.t, 1)
          // 弹出折痕阴影
          c.fillStyle = 'rgba(0,0,0,0.12)'
          c.beginPath()
          c.ellipse(ccx, cby + CH * 0.01, cw2 * 0.55, CH * 0.02, 0, 0, TAU)
          c.fill()
        }
      }
      // 封面（绕书脊翻开）：宽度按 cos 压缩，翻过一半后显示封面背面
      const ang = ko * Math.PI
      const cwid = CW * Math.cos(ang)
      if (cwid > 0.5) {
        const front = true
        const x1 = bxS
        const x2 = bxS + cwid
        const skew = Math.sin(ang) * CH * 0.06
        c.save()
        c.beginPath()
        c.moveTo(x1, top)
        c.lineTo(x2, top - skew)
        c.lineTo(x2, top + CH + skew)
        c.lineTo(x1, top + CH)
        c.closePath()
        c.fillStyle = front ? lin(c, x1, top, x2, top + CH, [shade(acc, 0.2), acc, shade(acc, -0.25)]) : '#F3E7D6'
        c.fill()
        if (front) {
          c.clip()
          // 封面插画：气球 + 烫金字（随宽度压缩）
          c.translate(x1, 0)
          c.scale(Math.max(0.01, cwid / CW), 1)
          const fx = CW / 2
          for (let i = 0; i < 3; i++) balloon(c, fx + (i - 1) * CW * 0.22, top + CH * (0.32 + (i % 2) * 0.06), CW * 0.1, ['#FFD34D', '#4FC3F7', '#FFFFFF'][i], (i - 1) * 0.15, CH * 0.18, m.t, i)
          const cv = m.s('cover')
          text(c, cv, fx, top + CH * 0.78, { size: CW * 0.13, weight: 700, fam: 'script', color: lin(c, 0, top + CH * 0.72, 0, top + CH * 0.84, ['#FFF1C1', '#E8B85A', '#B8862F']), maxW: CW * 0.86, shadow: 'rgba(0,0,0,0.3)', blur: CW * 0.02 })
        }
        // 翻页阴影
        c.restore()
        if (ko > 0 && ko < 1) {
          c.fillStyle = `rgba(0,0,0,${0.25 * Math.sin(ang)})`
          c.fillRect(bxS, top, CW * 0.3 * Math.sin(ang), CH)
        }
      }
      c.restore()
      // 亮片
      const kg = m.k(tO + 0.5, 1.5, E.out2)
      if (kg > 0 && kg < 1) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        c.beginPath()
        for (let i = 0; i < 40; i++) {
          const a = -Math.PI / 2 + (hash(i, 1) - 0.5) * 2.6
          const v = CH * (0.4 + hash(i, 2) * 0.6)
          const px = cx + Math.cos(a) * v * kg
          const py = cy + Math.sin(a) * v * kg + CH * 0.4 * kg * kg
          const r = u * (0.3 + hash(i, 3) * 0.5) * (1 - kg)
          c.moveTo(px + r, py)
          c.arc(px, py, r, 0, TAU)
        }
        c.fillStyle = '#FFE7A0'
        c.fill()
        c.restore()
      }
    }
  }),

  motion({
    id: 'bd-age-odometer',
    name: '岁数计数',
    cat: 'birthday',
    sec: 7,
    build: 3.2,
    note: '「今天 xx 岁啦」年龄滚动计数：画面中间一组复古机械计数器（奶油色圆角窗口里一格格数字滚轮，滚轮上下边缘有圆柱透视的明暗渐变），从 0 一路滚到实际岁数，越接近越慢、最后一格「咔哒」到位回弹；滚轮右边一个大号「岁」字，下方一条缎带写出生年份到今年，到位瞬间周围放出一圈彩色光点和小星星。成人礼、整岁生日、「我 x 岁了」自述、年龄揭晓用',
    params: [P.num('age', '岁数', 18, 1, 120, 1), P.text('unit', '单位', '岁'), P.text('sub', '缎带文字', '2008 → 2026'), P.text('text', '上方小字', '今天我'), P.accent('#FF5C8A')],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', '#FF5C8A')
      const kIn = m.k(0, 0.6, E.outBack)
      if (kIn <= 0) return
      const age = Math.round(clamp(m.n('age', 18), 1, 120))
      const digs = String(age).length
      const D = m.P ? w * 0.2 : h * 0.22
      const dw = D * 0.72
      const gap = D * 0.08
      const uw = D * 0.95
      const totW = digs * dw + (digs - 1) * gap + uw
      const x0 = w / 2 - totW / 2
      const cy = m.P ? h * 0.42 : h * 0.47
      const kr = m.k(0.5, 2.2, E.out4)
      const v = age * kr
      c.save()
      c.globalAlpha = m.A * clamp(kIn)
      c.translate(w / 2, cy)
      c.scale(clamp(kIn), clamp(kIn))
      c.translate(-w / 2, -cy)
      // 底座
      shadow(c, 'rgba(0,0,0,0.45)', D * 0.2, D * 0.06)
      fillRR(c, x0 - D * 0.18, cy - D * 0.68, digs * dw + (digs - 1) * gap + D * 0.36, D * 1.36, D * 0.18, lin(c, 0, cy - D * 0.7, 0, cy + D * 0.7, ['#3A2A3A', '#1E1420']))
      noShadow(c)
      for (let i = 0; i < digs; i++) {
        const pw = Math.pow(10, digs - 1 - i)
        // 本位数值（带小数，用于滚动）：低位连续滚，高位在低位进位时才滚
        const raw = v / pw
        const whole = Math.floor(raw)
        let f = raw - whole
        if (pw > 1) {
          const low = v % pw
          f = low > pw - 1 ? low - (pw - 1) : 0
        }
        const d = whole % 10
        const x = x0 + i * (dw + gap)
        const y = cy - D * 0.55
        const wh = D * 1.1
        c.save()
        c.beginPath()
        c.rect(x, y, dw, wh)
        c.clip()
        fillRR(c, x, y, dw, wh, D * 0.08, CREAM)
        const step = D * 0.95
        for (let k = -1; k <= 1; k++) {
          const val = (d + k + 10) % 10
          const yy = cy + k * step - f * step
          text(c, String(val), x + dw / 2, yy, { size: D * 0.82, weight: 900, fam: 'num', color: '#2A1A22' })
        }
        // 圆柱明暗
        c.fillStyle = lin(c, 0, y, 0, y + wh, ['rgba(40,20,30,0.75)', 'rgba(40,20,30,0)', 'rgba(255,255,255,0.15)', 'rgba(40,20,30,0)', 'rgba(40,20,30,0.75)'])
        c.fillRect(x, y, dw, wh)
        c.restore()
        strokeRR(c, x, y, dw, wh, D * 0.08, 'rgba(255,255,255,0.15)', Math.max(1, D * 0.01))
      }
      c.restore()
      const done = kr >= 1
      const kd = m.k(2.7, 0.4, E.outBack)
      // 岁
      const ux = x0 + digs * dw + (digs - 1) * gap + uw * 0.58
      text(c, m.s('unit'), ux, cy + D * 0.06, { size: D * 0.82 * (done ? 0.9 + 0.1 * clamp(kd) : 0.9), weight: 900, fam: 'round', color: '#FFFFFF', stroke: acc, sw: D * 0.08, a: clamp(kIn), shadow: rgba(acc, 0.6), blur: D * 0.2 })
      text(c, m.s('text'), w / 2, cy - D * 0.95, { size: D * 0.24, weight: 800, fam: 'round', color: '#FFFFFF', a: clamp(kIn), shadow: HALO, blur: u * 1.5 })
      // 缎带
      if (kd > 0) {
        const s = m.s('sub')
        const rs = D * 0.2
        const rw = measure(c, s, { size: rs, weight: 900, fam: 'num' }) + rs * 3
        const ry = cy + D * 0.95
        c.save()
        c.translate(w / 2, ry)
        c.scale(clamp(kd), 1)
        const rh = rs * 1.8
        for (const sd of [-1, 1]) {
          c.beginPath()
          c.moveTo(sd * rw * 0.42, -rh * 0.3)
          c.lineTo(sd * (rw / 2 + rh * 0.8), -rh * 0.3)
          c.lineTo(sd * (rw / 2 + rh * 0.45), rh * 0.2)
          c.lineTo(sd * (rw / 2 + rh * 0.8), rh * 0.7)
          c.lineTo(sd * rw * 0.42, rh * 0.7)
          c.closePath()
          c.fillStyle = shade(acc, -0.35)
          c.fill()
        }
        fillRR(c, -rw / 2, -rh / 2, rw, rh, 0, lin(c, 0, -rh / 2, 0, rh / 2, [shade(acc, 0.15), shade(acc, -0.1)]))
        text(c, s, 0, 0, { size: rs, weight: 900, fam: 'num', color: '#FFFFFF' })
        c.restore()
      }
      // 到位光点
      if (done) {
        const p = clamp((m.T - 2.7) / 1.2)
        if (p < 1) {
          for (let ci = 0; ci < CANDY.length; ci++) {
            c.beginPath()
            for (let i = ci; i < 36; i += CANDY.length) {
              const a = (i / 36) * TAU + hash(i, 1) * 0.3
              const r = D * (1 + E.out3(p) * 1.4) * (0.8 + hash(i, 2) * 0.4)
              const px = w / 2 + Math.cos(a) * r * 1.4
              const py = cy + Math.sin(a) * r
              const rr2 = D * 0.035 * (1 - p)
              c.moveTo(px + rr2, py)
              c.arc(px, py, rr2, 0, TAU)
            }
            c.fillStyle = CANDY[ci]
            c.fill()
          }
        }
      }
    }
  }),

  motion({
    id: 'bd-fireworks',
    name: '生日烟花',
    cat: 'birthday',
    sec: 8,
    build: 3,
    note: '夜空生日烟花秀：画面上方压暗成夜空，几枚礼花弹拖着火星尾迹从下方升空，到顶「嘭」地炸开——菊花型（放射状光点带拖尾、慢慢下坠变暗）、牡丹型（双层不同颜色）、垂柳型（金色长尾垂落）轮流绽放，每次炸开瞬间天空被照亮一下；在第三发之后，中间用星火粒子拼出的祝福文字亮起并闪烁。生日夜、跨年式庆祝、浪漫惊喜、片尾高光用',
    params: [P.text('text', '祝福', 'HAPPY BIRTHDAY'), P.text('sub', '小字', '祝你岁岁平安'), P.accent('#FFD34D')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#FFD34D')
      const kIn = m.k(0, 0.8, E.out2)
      if (kIn <= 0) return
      const skyH = m.P ? h * 0.7 : h * 0.8
      c.fillStyle = lin(c, 0, 0, 0, skyH, [rgba('#060818', 0.88 * kIn), rgba('#120A2A', 0.6 * kIn), 'rgba(18,10,42,0)'])
      c.fillRect(0, 0, w, skyH)
      const shells: Array<{ t: number; x: number; y: number; kind: number; c1: string; c2: string }> = [
        { t: 0.4, x: 0.3, y: 0.22, kind: 0, c1: '#FF5C8A', c2: '#FFD34D' },
        { t: 1.1, x: 0.72, y: 0.18, kind: 1, c1: '#4FC3F7', c2: '#B69CFF' },
        { t: 1.8, x: 0.5, y: 0.14, kind: 2, c1: acc, c2: '#FFB020' },
        { t: 3.2, x: 0.22, y: 0.28, kind: 1, c1: '#22C55E', c2: '#FFFFFF' },
        { t: 3.9, x: 0.8, y: 0.3, kind: 0, c1: '#FF7A45', c2: '#FFD34D' },
        { t: 5, x: 0.45, y: 0.2, kind: 2, c1: '#FFE7A0', c2: '#FFB020' }
      ]
      const R0 = Math.min(w, h) * 0.27
      let flash = 0
      c.save()
      c.globalCompositeOperation = 'lighter'
      // 循环：6 秒一轮
      const T = m.T % 6.5
      shells.forEach((s, si) => {
        const up = 0.7
        const dt = T - s.t
        if (dt < 0) return
        const bx = w * s.x
        const by = h * s.y
        const sy = skyH * 1.05
        if (dt < up) {
          const p = E.out2(dt / up)
          const x = bx + Math.sin(p * 3) * u
          const y = lerp(sy, by, p)
          // 上升尾迹
          c.beginPath()
          for (let i = 0; i < 8; i++) {
            const q = i / 8
            const ty = y + q * h * 0.08
            const r = u * 0.35 * (1 - q)
            c.moveTo(x + r, ty)
            c.arc(x + Math.sin(i + m.t * 20) * u * 0.3, ty, r, 0, TAU)
          }
          c.fillStyle = rgba('#FFE7A0', 0.9)
          c.fill()
          return
        }
        const e = dt - up
        if (e > 2.4) return
        if (e < 0.15) flash = Math.max(flash, 1 - e / 0.15)
        const fade = clamp(1 - e / 2.4)
        const N = s.kind === 2 ? 34 : 46
        for (let layer = 0; layer < (s.kind === 1 ? 2 : 1); layer++) {
          const col = layer ? s.c2 : s.c1
          const rad = R0 * (layer ? 0.55 : 1) * (s.kind === 2 ? 0.85 : 1)
          c.beginPath()
          for (let i = 0; i < N; i++) {
            const a = (i / N) * TAU + hash(i, si) * 0.1
            const sp = 0.85 + hash(i, si + 7) * 0.3
            // 拖尾：往回取几个点
            const tl = s.kind === 2 ? 6 : 3
            for (let k = 0; k < tl; k++) {
              const e2 = Math.max(0, e - k * 0.05)
              const ex2 = 1 - Math.exp(-e2 * 3.2)
              const g2 = e2 * e2 * R0 * (s.kind === 2 ? 0.55 : 0.22)
              const qx = bx + Math.cos(a) * rad * sp * ex2
              const qy = by + Math.sin(a) * rad * sp * ex2 + g2
              const r = u * (0.75 - k * 0.1) * (0.4 + fade * 0.6)
              if (r <= 0.1) continue
              c.moveTo(qx + r, qy)
              c.arc(qx, qy, r, 0, TAU)
            }
          }
          const tw = s.kind === 0 && e > 1.2 ? (fract(m.t * 8 + si) < 0.5 ? 1 : 0.4) : 1
          c.fillStyle = rgba(s.kind === 2 ? '#FFD38A' : col, fade * tw)
          c.fill()
        }
      })
      c.restore()
      if (flash > 0) {
        c.fillStyle = rgba('#FFF4D6', 0.12 * flash)
        c.fillRect(0, 0, w, skyH)
      }
      // 星火文字
      const kt = m.k(2.6, 0.9, E.out3)
      if (kt > 0) {
        const s = m.s('text')
        const ts0 = m.P ? u * 10 : u * 9
        const ts = Math.min(ts0, (ts0 * z.W) / Math.max(1, measure(c, s, { size: ts0, weight: 900, fam: 'script' })))
        const ty = m.P ? skyH * 0.55 : skyH * 0.58
        const sparkle = 0.85 + 0.15 * Math.sin(m.t * 9)
        c.save()
        c.globalCompositeOperation = 'lighter'
        text(c, s, w / 2, ty, { size: ts, weight: 900, fam: 'script', color: rgba(acc, 0.35 * kt), stroke: rgba(acc, 0.5 * kt), sw: ts * 0.12 })
        c.restore()
        text(c, s, w / 2, ty, { size: ts, weight: 900, fam: 'script', color: rgba('#FFF6D8', kt * sparkle), shadow: rgba(acc, 0.9), blur: ts * 0.3 })
        // 字上随机闪的火星
        c.save()
        c.globalCompositeOperation = 'lighter'
        const tw = measure(c, s, { size: ts, weight: 900, fam: 'script' })
        c.beginPath()
        for (let i = 0; i < 24; i++) {
          const ph = fract(m.t * 1.5 + hash(i, 1))
          const px = w / 2 - tw / 2 + hash(i, 2) * tw
          const py = ty + (hash(i, 3) - 0.5) * ts * 0.8 + ph * ts * 0.4
          const r = u * 0.35 * (1 - ph) * kt
          c.moveTo(px + r, py)
          c.arc(px, py, r, 0, TAU)
        }
        c.fillStyle = '#FFF4C7'
        c.fill()
        c.restore()
        text(c, m.s('sub'), w / 2, ty + ts * 0.9, { size: ts * 0.32, weight: 800, fam: 'round', color: '#FFFFFF', a: m.k(3.2, 0.6), shadow: HALO, blur: u * 1.5 })
      }
    }
  })
]

/** 四角星路径并填充 */
function twinkle(c: C, x: number, y: number, r: number, col: string): void {
  if (r <= 0.3) return
  c.beginPath()
  c.moveTo(x, y - r)
  c.quadraticCurveTo(x, y, x + r, y)
  c.quadraticCurveTo(x, y, x, y + r)
  c.quadraticCurveTo(x, y, x - r, y)
  c.quadraticCurveTo(x, y, x, y - r)
  c.fillStyle = col
  c.fill()
}

/** 霓虹灯管（已建好的路径）：未通电的玻璃管 + 叠加的分层光晕 + 发白的灯芯。不用 shadowBlur */
function neonPath(c: C, col: string, on: number, lw: number): void {
  c.lineJoin = 'round'
  c.lineCap = 'round'
  if (on < 0.99) {
    c.strokeStyle = rgba(shade(col, -0.15), 0.3)
    c.lineWidth = lw
    c.stroke()
  }
  if (on <= 0) return
  c.save()
  c.globalCompositeOperation = 'lighter'
  const layers: Array<[number, number]> = [
    [6, 0.05],
    [3.6, 0.09],
    [2.1, 0.18]
  ]
  for (const [k, a] of layers) {
    c.strokeStyle = rgba(col, a * on)
    c.lineWidth = lw * k
    c.stroke()
  }
  c.restore()
  c.strokeStyle = rgba(shade(col, 0.2), on)
  c.lineWidth = lw
  c.stroke()
  c.strokeStyle = rgba('#FFFFFF', 0.88 * on)
  c.lineWidth = lw * 0.36
  c.stroke()
}

/** 霓虹字：分层描边做光晕，字身填偏白的灯色；未通电时只剩暗色玻璃管 */
function neonText(c: C, s: string, x: number, y: number, size: number, fam: Fam, weight: number, col: string, on: number): void {
  if (!s) return
  setFont(c, size, weight, fam)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.lineJoin = 'round'
  if (on < 0.99) {
    c.fillStyle = rgba(col, 0.16)
    c.fillText(s, x, y)
    c.strokeStyle = 'rgba(255,255,255,0.14)'
    c.lineWidth = Math.max(1, size * 0.012)
    c.strokeText(s, x, y)
  }
  if (on <= 0) return
  c.save()
  c.globalCompositeOperation = 'lighter'
  const layers: Array<[number, number]> = [
    [0.3, 0.05],
    [0.18, 0.1],
    [0.09, 0.2]
  ]
  for (const [k, a] of layers) {
    c.strokeStyle = rgba(col, a * on)
    c.lineWidth = size * k
    c.strokeText(s, x, y)
  }
  c.restore()
  c.strokeStyle = rgba(col, on)
  c.lineWidth = size * 0.045
  c.strokeText(s, x, y)
  c.fillStyle = rgba(mixColor(col, '#FFFFFF', 0.72), on)
  c.fillText(s, x, y)
}

/** 祥云：三团圆弧并成的云头 + 一笔回卷的云尾，flip=-1 镜像 */
function xiangyun(c: C, x: number, y: number, s: number, flip: number, fill: string, edge: string): void {
  c.save()
  c.translate(x, y)
  c.scale(flip, 1)
  c.beginPath()
  c.arc(-s * 0.42, s * 0.05, s * 0.3, 0, TAU)
  c.moveTo(s * 0.38, -s * 0.12)
  c.arc(0, -s * 0.12, s * 0.38, 0, TAU)
  c.moveTo(s * 0.72, s * 0.08)
  c.arc(s * 0.44, s * 0.08, s * 0.28, 0, TAU)
  // 先粗描再填：只留下并集的外轮廓
  c.strokeStyle = edge
  c.lineWidth = Math.max(2, s * 0.12)
  c.stroke()
  c.fillStyle = fill
  c.fill()
  c.lineWidth = Math.max(1, s * 0.06)
  // 云头里的回卷
  c.beginPath()
  for (let i = 0; i <= 24; i++) {
    const a = -Math.PI / 2 + (i / 24) * TAU * 1.15
    const r = s * 0.26 * (1 - i / 34)
    const px = Math.cos(a) * r
    const py = -s * 0.12 + Math.sin(a) * r
    if (i) c.lineTo(px, py)
    else c.moveTo(px, py)
  }
  c.stroke()
  // 云尾
  c.beginPath()
  c.moveTo(s * 0.7, s * 0.2)
  c.bezierCurveTo(s * 1.1, s * 0.3, s * 1.25, s * 0.05, s * 1.5, s * 0.18)
  c.lineWidth = Math.max(1, s * 0.09)
  c.stroke()
  c.restore()
}

const BIRTHDAY_B: MotionAssetDef[] = [
  motion({
    id: 'bd-party-hat',
    name: '派对帽喇叭',
    cat: 'birthday',
    sec: 6,
    build: 2.4,
    note: '派对帽 + 吹卷喇叭：一顶条纹锥形派对帽（顶上毛绒球、帽檐一圈波浪花边）从上方旋转落下、扣在画面上方中间并弹两下，两侧各一个吹卷（纸喇叭）「噗」地伸直展开、末端的流苏抖动，再卷回去，循环几次；帽子下面派对字样和名字，四周小星星闪。可以放在人物头顶位置当贴纸；生日派对、搞怪开场、庆祝时刻用',
    params: [P.text('text', '大字', "IT'S MY BIRTHDAY"), P.text('sub', '名字', '@小满'), P.accent('#7C4DFF')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#7C4DFF')
      const kd = m.k(0, 0.8, E.outBack)
      if (kd <= 0) return
      const H = m.P ? w * 0.34 : h * 0.34
      const cx = w / 2
      const baseY = m.P ? h * 0.36 : h * 0.44
      // outBack 超过 1 的部分正好做落地回弹
      const by = lerp(-H, baseY, kd)
      const rot = (1 - clamp(kd)) * 1.6 + Math.sin(m.t * 2) * 0.03
      const Wb = H * 0.7
      c.save()
      c.translate(cx, by)
      c.rotate(rot)
      // 帽身（锥形，带条纹）
      c.beginPath()
      c.moveTo(0, -H)
      c.lineTo(Wb / 2, 0)
      c.quadraticCurveTo(0, H * 0.12, -Wb / 2, 0)
      c.closePath()
      shadow(c, 'rgba(0,0,0,0.4)', H * 0.08, H * 0.03)
      c.fillStyle = lin(c, -Wb / 2, 0, Wb / 2, 0, [shade(acc, -0.25), shade(acc, 0.2), shade(acc, -0.3)])
      c.fill()
      noShadow(c)
      c.save()
      c.clip()
      c.beginPath()
      for (let i = -3; i < 10; i++) {
        const y = -H + i * H * 0.16
        c.moveTo(-Wb, y)
        c.lineTo(Wb, y + H * 0.3)
        c.lineTo(Wb, y + H * 0.36)
        c.lineTo(-Wb, y + H * 0.06)
        c.closePath()
      }
      c.fillStyle = 'rgba(255,211,77,0.85)'
      c.fill()
      // 波点
      c.beginPath()
      for (let i = 0; i < 14; i++) {
        const px = (hash(i, 1) - 0.5) * Wb * 0.8
        const py = -H * (0.1 + hash(i, 2) * 0.75)
        c.moveTo(px + H * 0.018, py)
        c.arc(px, py, H * 0.018, 0, TAU)
      }
      c.fillStyle = 'rgba(255,255,255,0.8)'
      c.fill()
      c.restore()
      // 花边帽檐
      c.beginPath()
      const sc = 14
      for (let i = 0; i <= sc; i++) {
        const q = i / sc
        const x = -Wb / 2 + Wb * q
        const y = Math.sin(q * Math.PI) * H * 0.06
        const bump = H * 0.05
        if (i === 0) c.moveTo(x, y)
        else c.quadraticCurveTo(x - Wb / sc / 2, y + bump * 1.6, x, y)
      }
      c.lineTo(Wb / 2, -H * 0.02)
      c.quadraticCurveTo(0, H * 0.04, -Wb / 2, -H * 0.02)
      c.closePath()
      c.fillStyle = '#FFFFFF'
      c.fill()
      // 毛绒球
      const pr = H * 0.11
      c.beginPath()
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU
        c.moveTo(Math.cos(a) * pr * 1.05, -H + Math.sin(a) * pr * 1.05)
        c.arc(Math.cos(a) * pr * 0.75, -H + Math.sin(a) * pr * 0.75, pr * 0.4, 0, TAU)
      }
      c.fillStyle = '#FF5C8A'
      c.fill()
      dot(c, -pr * 0.25, -H - pr * 0.25, pr * 0.3, 'rgba(255,255,255,0.45)')
      c.restore()
      // 吹卷喇叭
      const ky = m.k(0.9, 0.4)
      if (ky > 0) {
        for (const sd of [-1, 1]) {
          const mx = cx + sd * Wb * 0.85
          const my = by - H * 0.15
          const cyc = fract((m.T - 0.9) * 0.55 + (sd > 0 ? 0.5 : 0))
          const ext = cyc < 0.35 ? E.out3(cyc / 0.35) : cyc < 0.6 ? 1 : 1 - E.io2((cyc - 0.6) / 0.4)
          const Lw = H * 1.1
          const ang = sd > 0 ? -0.35 : Math.PI + 0.35
          c.save()
          c.translate(mx, my)
          c.rotate(ang)
          // 吹嘴
          fillRR(c, -H * 0.12, -H * 0.035, H * 0.14, H * 0.07, H * 0.02, '#FFD34D')
          // 纸管：直的部分 + 卷起的部分（卷曲半径随伸展变小）
          const straight = Lw * ext
          c.strokeStyle = CANDY[sd > 0 ? 2 : 0]
          c.lineWidth = H * 0.07
          c.lineCap = 'butt'
          c.beginPath()
          c.moveTo(0, 0)
          c.lineTo(straight, 0)
          const coil = Lw - straight
          if (coil > 1) {
            const r = Math.max(H * 0.04, coil / (TAU * 1.2))
            let a0 = -Math.PI / 2
            let x = straight
            let y = 0
            const turns = coil / r
            for (let s = 0; s < 24; s++) {
              const da = turns / 24
              const rr2 = r * (1 - s / 34)
              x += Math.cos(a0 + Math.PI / 2) * rr2 * da
              y += Math.sin(a0 + Math.PI / 2) * rr2 * da
              a0 += da
              c.lineTo(x, y)
            }
          }
          c.stroke()
          // 条纹描边
          c.strokeStyle = 'rgba(255,255,255,0.5)'
          c.lineWidth = H * 0.015
          c.stroke()
          // 流苏
          if (ext > 0.9) {
            c.beginPath()
            for (let i = 0; i < 5; i++) {
              const a = (i - 2) * 0.25 + Math.sin(m.t * 30 + i) * 0.15
              c.moveTo(straight, 0)
              c.lineTo(straight + Math.cos(a) * H * 0.15, Math.sin(a) * H * 0.15)
            }
            c.strokeStyle = '#FFD34D'
            c.lineWidth = H * 0.015
            c.stroke()
          }
          c.restore()
        }
      }
      // 闪烁星
      for (let i = 0; i < 6; i++) {
        const a = hash(i, 4) * TAU
        const r = H * (0.9 + hash(i, 5) * 0.5)
        twinkle(c, cx + Math.cos(a) * r * 1.3, by - H * 0.5 + Math.sin(a) * r * 0.8, H * 0.06 * Math.max(0, Math.sin(m.t * 3 + i * 1.3)) * clamp(kd), '#FFE7A0')
      }
      const kt = m.k(1, 0.6, E.outBack)
      if (kt > 0) {
        const s = m.s('text')
        const ts0 = m.P ? u * 8 : u * 7
        const ts = Math.min(ts0, (ts0 * z.W) / Math.max(1, measure(c, s, { size: ts0, weight: 900, fam: 'impact' })))
        const ty = by + H * 0.5
        c.save()
        c.translate(w / 2, ty)
        c.rotate(-0.04)
        c.scale(clamp(kt), clamp(kt))
        text(c, s, 0, 0, { size: ts, weight: 900, fam: 'impact', color: '#FFD34D', stroke: shade(acc, -0.3), sw: ts * 0.16, shadow: 'rgba(0,0,0,0.4)', blur: ts * 0.15 })
        c.restore()
        text(c, m.s('sub'), w / 2, ty + ts * 0.95, { size: ts * 0.45, weight: 800, fam: 'round', color: '#FFFFFF', a: clamp(kt), shadow: HALO, blur: u * 1.5 })
      }
    }
  }),

  motion({
    id: 'bd-song-lyrics',
    name: '生日歌',
    cat: 'birthday',
    sec: 10,
    build: 1.2,
    note: 'KTV 式生日歌字幕：画面下方一块半透明圆角歌词条，上面两行歌词交替出现（当前唱的一行大、下一行小而淡），当前行文字按节拍从左往右被糖果色渐变「填色」扫过，扫到的字轻轻跳一下；歌词条上方一根五线谱飘带，音符随节拍一个个从左边冒出、沿五线谱上下跳着往右飘走，左侧一个小话筒图标随音量起伏。唱生日歌片段、亲友合唱、生日 vlog 背景字幕用',
    params: [P.text('text', '歌词（分号分行）', '祝你生日快乐；祝你生日快乐；祝你生日快乐小满；祝你生日快乐'), P.num('bpm', '节拍 BPM', 96, 50, 160, 1), P.accent('#FF5C8A')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#FF5C8A')
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const lines = items(m.s('text'), 8)
      if (!lines.length) return
      const beat = 60 / clamp(m.n('bpm', 96), 50, 160)
      const perLine = beat * 6
      const t = Math.max(0, m.T - 0.6)
      const li = Math.floor(t / perLine) % lines.length
      const lp = fract(t / perLine)
      const W = m.P ? z.W : Math.min(z.W * 0.7, u * 130)
      const fs = m.P ? u * 7 : u * 6.2
      const bh = fs * 3.4
      const x0 = w / 2 - W / 2
      const by = (m.P ? h * 0.78 : h * 0.84) - bh + (1 - kIn) * u * 4
      c.save()
      c.globalAlpha = m.A * kIn
      fillRR(c, x0, by, W, bh, bh * 0.25, 'rgba(10,8,20,0.6)')
      strokeRR(c, x0 + 0.5, by + 0.5, W - 1, bh - 1, bh * 0.25, 'rgba(255,255,255,0.12)', 1)
      c.restore()
      // 话筒
      const vol = 0.5 + 0.5 * Math.abs(Math.sin(t / beat * Math.PI))
      const mx = x0 + fs * 1.1
      const my = by + bh / 2
      dot(c, mx, my, fs * 0.75, rgba(acc, 0.2 + vol * 0.2))
      fillRR(c, mx - fs * 0.18, my - fs * 0.45, fs * 0.36, fs * 0.6, fs * 0.18, '#FFFFFF')
      c.save()
      c.strokeStyle = '#FFFFFF'
      c.lineWidth = Math.max(1.2, fs * 0.07)
      c.beginPath()
      c.arc(mx, my - fs * 0.12, fs * 0.3, 0.1 * Math.PI, 0.9 * Math.PI)
      c.moveTo(mx, my + fs * 0.18)
      c.lineTo(mx, my + fs * 0.38)
      c.stroke()
      c.restore()
      // 当前行 + 下一行
      const cur = lines[li]
      const nxt = lines[(li + 1) % lines.length]
      const tx = x0 + fs * 2.4
      const avail = W - fs * 3.2
      const cs = Math.min(fs, (fs * avail) / Math.max(1, measure(c, cur, { size: fs, weight: 900, fam: 'round' })))
      const chars = Array.from(cur)
      const n = chars.length
      const fillN = clamp(lp / 0.85) * n
      let x = tx
      const y = by + bh * 0.4
      const grad = lin(c, tx, 0, tx + avail, 0, [acc, '#FFB020', '#4FC3F7'])
      chars.forEach((ch, i) => {
        const cw = measure(c, ch, { size: cs, weight: 900, fam: 'round' })
        const f = clamp(fillN - i)
        const hop = f > 0 && f < 1 ? Math.sin(f * Math.PI) * cs * 0.15 : 0
        text(c, ch, x + cw / 2, y - hop, { size: cs, weight: 900, fam: 'round', color: '#FFFFFF', stroke: 'rgba(0,0,0,0.5)', sw: cs * 0.1 })
        if (f > 0) {
          c.save()
          c.beginPath()
          c.rect(x, y - cs, cw * f, cs * 2)
          c.clip()
          text(c, ch, x + cw / 2, y - hop, { size: cs, weight: 900, fam: 'round', color: grad, stroke: '#FFFFFF', sw: cs * 0.06 })
          c.restore()
        }
        x += cw
      })
      text(c, nxt, tx + fs * 1.2, by + bh * 0.78, { size: cs * 0.6, weight: 700, fam: 'round', color: 'rgba(255,255,255,0.55)', align: 'left', maxW: avail })
      // 五线谱飘带 + 音符
      const sy = by - fs * 2.6
      const sg = fs * 0.22
      const wave = (xx: number): number => Math.sin(xx / W * TAU + m.t * 0.8) * fs * 0.4
      c.save()
      c.strokeStyle = rgba('#FFFFFF', 0.45 * kIn)
      c.lineWidth = Math.max(1, u * 0.12)
      c.beginPath()
      for (let k = 0; k < 5; k++) {
        for (let i = 0; i <= 40; i++) {
          const xx = x0 + (W * i) / 40
          const yy = sy + (k - 2) * sg + wave(xx - x0)
          if (i) c.lineTo(xx, yy)
          else c.moveTo(xx, yy)
        }
      }
      c.stroke()
      c.restore()
      const nb = Math.floor(t / beat)
      for (let j = 0; j < 7; j++) {
        const bi = nb - j
        if (bi < 0) continue
        const age = (t - bi * beat) / (beat * 7)
        const xx = x0 + W * age
        if (xx > x0 + W) continue
        const step = Math.floor(hash(bi, 3) * 7) - 3
        const yy = sy + step * sg * 0.5 + wave(xx - x0) - Math.sin(clamp(age * 7) * Math.PI) * fs * 0.3
        const col = CANDY[bi % CANDY.length]
        const a = clamp(age * 10) * clamp((1 - age) * 4) * kIn
        c.save()
        c.globalAlpha = m.A * a
        c.beginPath()
        c.ellipse(xx, yy, sg * 0.75, sg * 0.55, -0.4, 0, TAU)
        c.fillStyle = col
        c.fill()
        line(c, xx + sg * 0.68, yy, xx + sg * 0.68, yy - fs * 0.9, col, Math.max(1.5, sg * 0.18))
        if (bi % 2) {
          c.beginPath()
          c.moveTo(xx + sg * 0.68, yy - fs * 0.9)
          c.quadraticCurveTo(xx + sg * 1.6, yy - fs * 0.6, xx + sg * 1.3, yy - fs * 0.35)
          c.strokeStyle = col
          c.lineWidth = Math.max(1.5, sg * 0.2)
          c.stroke()
        }
        c.restore()
      }
    }
  }),

  motion({
    id: 'bd-neon-sign',
    name: '霓虹灯牌',
    cat: 'birthday',
    sec: 8,
    build: 1.8,
    note: '派对霓虹灯牌：一块深色亚克力背板用两根细链从画面顶上吊下来、轻轻摆动，四角有金属螺丝；灯管先是暗着的玻璃管，然后心形、手写体主字、副字依次「滋滋」闪几下点亮，点亮后背板被灯光染上一层粉色，偶尔接触不良地闪一下；心形两侧的小星星交替追逐闪烁。生日派对、夜景 vlog、酒吧/包间庆生开场用',
    params: [P.text('text', '灯牌主字', 'Happy Birthday'), P.text('sub', '副字', '小满 · 18 岁'), P.color('subcol', '副字灯色', '#5CE1FF'), P.accent('#FF4FA3')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#FF4FA3')
      const ice = m.col('subcol', '#5CE1FF')
      const kIn = m.k(0, 0.6, E.out3)
      if (kIn <= 0) return
      const main = m.s('text') || 'Happy Birthday'
      const sub = m.s('sub')
      // 点亮：先接触不良地闪几下，之后稳定，偶尔跳一下
      const lit = (t0: number, seed: number): number => {
        const d = m.T - t0
        if (d < 0) return 0
        if (d < 0.5) return hash(Math.floor(d * 24), seed) > 0.42 ? 1 : 0.12
        return fract(m.t * 0.31 + seed * 0.17) < 0.012 ? 0.35 : 1
      }
      const PW = m.P ? z.W : Math.min(z.W * 0.62, u * 125)
      const fs0 = m.P ? u * 14 : u * 13
      const fs = Math.min(fs0, (fs0 * PW * 0.84) / Math.max(1, measure(c, main, { size: fs0, weight: 700, fam: 'script' })))
      const ss0 = fs * 0.44
      const ss = sub ? Math.min(ss0, (ss0 * PW * 0.72) / Math.max(1, measure(c, sub, { size: ss0, weight: 800, fam: 'round' }))) : 0
      const hs = fs * 0.88
      const PH = fs * 0.4 + hs + fs * 1.2 + (sub ? ss * 1.7 : 0) + fs * 0.35
      const cx = w / 2
      const top = (m.P ? h * 0.42 : h * 0.46) - PH / 2 - (1 - kIn) * u * 6
      const rad = u * 2.2
      const x0 = cx - PW / 2
      c.save()
      c.globalAlpha = m.A * kIn
      // 绕吊点轻摆
      c.translate(cx, 0)
      c.rotate(Math.sin(m.t * 0.9) * 0.006 + (1 - kIn) * 0.05)
      c.translate(-cx, 0)
      // 吊链
      for (const sd of [-1, 1]) {
        const x = cx + sd * PW * 0.32
        line(c, x, -u * 2, x, top + u * 0.6, 'rgba(20,20,26,0.5)', Math.max(1.5, u * 0.55))
        line(c, x, -u * 2, x, top + u * 0.6, 'rgba(225,228,236,0.85)', Math.max(1, u * 0.32), [u * 0.9, u * 0.4])
        dot(c, x, top + u * 0.9, u * 0.55, '#B9BDC8')
      }
      // 背板
      shadow(c, 'rgba(0,0,0,0.45)', u * 4, u * 1.2)
      fillRR(c, x0, top, PW, PH, rad, lin(c, 0, top, 0, top + PH, ['rgba(26,18,40,0.84)', 'rgba(10,8,18,0.86)']))
      noShadow(c)
      strokeRR(c, x0 + 0.5, top + 0.5, PW - 1, PH - 1, rad, 'rgba(255,255,255,0.18)', 1.2)
      const onH = lit(0.6, 1)
      const onM = lit(0.95, 2)
      const onS = lit(1.4, 3)
      const wash = Math.max(onM, onH * 0.6)
      if (wash > 0.2) {
        c.save()
        rr(c, x0, top, PW, PH, rad)
        c.clip()
        glow(c, cx, top + PH * 0.5, PW * 0.62, acc, 0.24 * wash)
        c.restore()
      }
      // 四角螺丝
      const sp = u * 2.3
      const screws: Array<[number, number]> = [
        [x0 + sp, top + sp],
        [x0 + PW - sp, top + sp],
        [x0 + sp, top + PH - sp],
        [x0 + PW - sp, top + PH - sp]
      ]
      for (const [sx, sy] of screws) {
        dot(c, sx, sy, u * 0.75, '#7D8290')
        dot(c, sx - u * 0.2, sy - u * 0.2, u * 0.3, '#ECEEF3')
      }
      // 心形灯管（heart 的 cy 偏上，往下挪一点让视觉居中）
      const hy = top + fs * 0.4 + hs * 0.5
      heart(c, cx, hy - hs * 0.08, hs)
      neonPath(c, acc, onH, Math.max(1.5, hs * 0.05))
      // 心形两侧小星：两两交替闪
      for (let i = 0; i < 4; i++) {
        const sd = i < 2 ? -1 : 1
        const far = i % 2
        const sx = cx + sd * hs * (1.05 + far * 0.5)
        const sy = hy + (far ? -hs * 0.28 : hs * 0.18)
        const chase = (Math.floor(m.t * 2.6) + i) % 2 ? 1 : 0.25
        star(c, sx, sy, hs * (far ? 0.14 : 0.2), hs * (far ? 0.055 : 0.08), 5, -Math.PI / 2 + i)
        neonPath(c, i % 2 ? ice : '#FFD34D', lit(1.7 + i * 0.08, 5 + i) * chase, Math.max(1.2, hs * 0.03))
      }
      // 主字 + 副字
      const my = hy + hs * 0.5 + fs * 0.62
      neonText(c, main, cx, my, fs, 'script', 700, acc, onM)
      if (sub) neonText(c, sub, cx, my + fs * 0.6 + ss * 0.85, ss, 'round', 800, ice, onS)
      c.restore()
    }
  }),

  motion({
    id: 'bd-longevity-seal',
    name: '寿宴金章',
    cat: 'birthday',
    sec: 9,
    build: 2.2,
    note: '长辈寿宴开场：左右两条红底金字对联从上往下展开（上面木轴固定、下面木轴往下滚），中间一枚金色圆章弹出——外圈一圈金珠、回纹环、红色内盘中间一个烫金大「寿」字，章面定时扫过一道金光，两侧祥云托底；圆章下方一条燕尾红绶带从中间往两边展开写着「恭祝 奶奶 八十大寿」，金粉从下往上缓缓飘。给爷爷奶奶、外公外婆过寿、家宴视频用',
    params: [
      P.text('text', '绶带文字', '恭祝 奶奶 八十大寿'),
      P.text('left', '上联', '福如东海长流水'),
      P.text('right', '下联', '寿比南山不老松'),
      P.text('char', '中心字', '寿'),
      P.accent('#C8102E')
    ],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', '#C8102E')
      const GOLD_HI = '#FFF1B8'
      const GOLD_LO = '#A8741A'
      if (m.k(0, 0.3) <= 0) return
      // —— 对联 ——
      const kU = m.k(0.2, 1.1, E.io2)
      const cs = m.P ? u * 7 : u * 5.2
      const sw = cs * 1.55
      const sTop = m.P ? h * 0.13 : h * 0.08
      const pairs: Array<[string, number]> = [
        [m.s('left'), m.P ? w * 0.1 : w * 0.13],
        [m.s('right'), m.P ? w * 0.9 : w * 0.87]
      ]
      for (const [s, sx] of pairs) {
        const chs = Array.from(s).slice(0, 9)
        if (!chs.length) continue
        const full = chs.length * cs * 1.28 + cs * 0.9
        const hh = full * kU
        const x = sx - sw / 2
        c.save()
        c.globalAlpha = m.A
        // 纸
        if (hh > 1) {
          shadow(c, 'rgba(0,0,0,0.35)', u * 2, u * 0.6)
          c.fillStyle = lin(c, x, 0, x + sw, 0, [shade(acc, -0.25), acc, shade(acc, -0.2)])
          c.fillRect(x, sTop, sw, hh)
          noShadow(c)
          c.strokeStyle = rgba(GOLD, 0.85)
          c.lineWidth = Math.max(1, cs * 0.04)
          c.strokeRect(x + cs * 0.12, sTop + cs * 0.1, sw - cs * 0.24, Math.max(0, hh - cs * 0.2))
          c.save()
          c.beginPath()
          c.rect(x, sTop, sw, hh)
          c.clip()
          chs.forEach((ch, i) => {
            text(c, ch, sx, sTop + cs * 0.45 + cs * 0.64 + i * cs * 1.28, { size: cs, weight: 900, fam: 'kai', color: lin(c, 0, sTop, 0, sTop + full, [GOLD_HI, GOLD, '#E0A93A']), stroke: shade(acc, -0.5), sw: cs * 0.05 })
          })
          c.restore()
        }
        // 上下木轴
        const rodW = sw * 1.22
        const rodH = cs * 0.32
        for (const ry of [sTop - rodH * 0.5, sTop + hh - rodH * 0.5]) {
          fillRR(c, sx - rodW / 2, ry, rodW, rodH, rodH / 2, lin(c, 0, ry, 0, ry + rodH, ['#8A4B22', '#5A2D12', '#3A1C0A']))
          dot(c, sx - rodW / 2, ry + rodH / 2, rodH * 0.62, GOLD)
          dot(c, sx + rodW / 2, ry + rodH / 2, rodH * 0.62, GOLD)
        }
        c.restore()
      }
      // —— 金章 ——
      const kM = m.k(0.7, 0.8, E.outBack)
      const R = m.P ? w * 0.25 : h * 0.19
      const cx = w / 2
      const cy = m.P ? h * 0.37 : h * 0.42
      if (kM > 0) {
        c.save()
        c.globalAlpha = m.A * clamp(kM * 1.5)
        c.translate(cx, cy)
        c.scale(kM, kM)
        c.rotate((1 - clamp(kM)) * -0.6)
        glow(c, 0, 0, R * 1.75, GOLD, 0.32)
        // 祥云托底
        xiangyun(c, -R * 0.75, R * 0.98, R * 0.42, -1, CREAM, GOLD_LO)
        xiangyun(c, R * 0.75, R * 0.98, R * 0.42, 1, CREAM, GOLD_LO)
        // 外圈金珠
        c.beginPath()
        const nb = 32
        for (let i = 0; i < nb; i++) {
          const a = (i / nb) * TAU + m.t * 0.05
          const bx = Math.cos(a) * R * 1.07
          const by = Math.sin(a) * R * 1.07
          c.moveTo(bx + R * 0.045, by)
          c.arc(bx, by, R * 0.045, 0, TAU)
        }
        c.fillStyle = radial(c, -R * 0.4, -R * 0.5, R * 0.2, R * 1.3, [GOLD_HI, GOLD, GOLD_LO])
        c.fill()
        // 金盘
        shadow(c, 'rgba(60,20,0,0.45)', R * 0.12, R * 0.04)
        dot(c, 0, 0, R, radial(c, -R * 0.35, -R * 0.4, R * 0.1, R * 1.25, [GOLD_HI, GOLD, GOLD_LO]))
        noShadow(c)
        c.lineWidth = R * 0.028
        c.strokeStyle = shade(GOLD, -0.45)
        c.beginPath()
        c.arc(0, 0, R * 0.93, 0, TAU)
        c.stroke()
        // 回纹环
        c.beginPath()
        const nk = 20
        for (let i = 0; i < nk; i++) {
          const a = (i / nk) * TAU
          const ca = Math.cos(a)
          const sa = Math.sin(a)
          const P2 = (r: number, t: number): [number, number] => [ca * r - sa * t, sa * r + ca * t]
          const q = R * 0.045
          const r0 = R * 0.865
          const pts: Array<[number, number]> = [
            [r0 + q, -q * 1.4],
            [r0 + q, q * 1.2],
            [r0 - q, q * 1.2],
            [r0 - q, -q * 0.4],
            [r0 + q * 0.1, -q * 0.4],
            [r0 + q * 0.1, q * 0.3]
          ]
          pts.forEach(([pr, pt], j) => {
            const [px, py] = P2(pr, pt)
            if (j) c.lineTo(px, py)
            else c.moveTo(px, py)
          })
        }
        c.lineWidth = Math.max(1, R * 0.016)
        c.strokeStyle = shade(GOLD, -0.5)
        c.stroke()
        // 红色内盘
        dot(c, 0, 0, R * 0.78, radial(c, -R * 0.2, -R * 0.25, R * 0.05, R * 0.85, [shade(acc, 0.2), acc, shade(acc, -0.45)]))
        c.lineWidth = R * 0.02
        c.strokeStyle = rgba(GOLD_HI, 0.7)
        c.beginPath()
        c.arc(0, 0, R * 0.74, 0, TAU)
        c.stroke()
        // 烫金大字
        const ch = Array.from(m.s('char') || '寿')[0] ?? '寿'
        const ts = R * 1.02
        text(c, ch, 0, R * 0.03, { size: ts, weight: 900, fam: 'kai', color: lin(c, 0, -ts * 0.5, 0, ts * 0.5, [GOLD_HI, GOLD, '#C98A1E']), stroke: shade(acc, -0.6), sw: ts * 0.07, shadow: 'rgba(40,0,0,0.5)', blur: ts * 0.06, oy: ts * 0.02 })
        // 扫光
        const q = fract((m.t - 1.4) / 3.4)
        if (m.T > 1.4 && q < 0.32) {
          const bx = lerp(-R * 1.6, R * 1.6, q / 0.32)
          c.save()
          c.beginPath()
          c.arc(0, 0, R, 0, TAU)
          c.clip()
          c.fillStyle = lin(c, bx - R * 0.35, -R, bx + R * 0.35, R, ['rgba(255,250,220,0)', 'rgba(255,250,220,0.5)', 'rgba(255,250,220,0)'])
          c.fillRect(-R, -R, R * 2, R * 2)
          c.restore()
        }
        c.restore()
      }
      // —— 燕尾绶带 ——
      const kR = m.k(1.4, 0.7, E.out3)
      const label = m.s('text')
      if (kR > 0 && label) {
        const ry = cy + R * (m.P ? 1.55 : 1.5)
        const fs0 = m.P ? u * 6.2 : u * 5
        const maxW = m.P ? w * 0.62 : w * 0.5
        const fs = Math.min(fs0, (fs0 * maxW) / Math.max(1, measure(c, label, { size: fs0, weight: 900, fam: 'kai', ls: fs0 * 0.12 })))
        const bw = measure(c, label, { size: fs, weight: 900, fam: 'kai', ls: fs * 0.12 }) + fs * 2.2
        const bh = fs * 1.75
        const half = (bw / 2) * kR
        c.save()
        c.globalAlpha = m.A
        // 两端燕尾（在主带后面、略低）
        const tail = bh * 0.9
        for (const sd of [-1, 1]) {
          const ex = cx + sd * half
          c.beginPath()
          c.moveTo(ex - sd * tail * 0.3, ry - bh * 0.3)
          c.lineTo(ex + sd * tail, ry - bh * 0.3)
          c.lineTo(ex + sd * tail * 0.62, ry + bh * 0.2)
          c.lineTo(ex + sd * tail, ry + bh * 0.7)
          c.lineTo(ex - sd * tail * 0.3, ry + bh * 0.7)
          c.closePath()
          c.fillStyle = shade(acc, -0.38)
          c.fill()
        }
        shadow(c, 'rgba(0,0,0,0.35)', u * 1.5, u * 0.5)
        c.fillStyle = lin(c, 0, ry - bh / 2, 0, ry + bh / 2, [shade(acc, 0.12), acc, shade(acc, -0.22)])
        c.fillRect(cx - half, ry - bh / 2, half * 2, bh)
        noShadow(c)
        line(c, cx - half, ry - bh * 0.36, cx + half, ry - bh * 0.36, rgba(GOLD, 0.8), Math.max(1, fs * 0.05))
        line(c, cx - half, ry + bh * 0.36, cx + half, ry + bh * 0.36, rgba(GOLD, 0.8), Math.max(1, fs * 0.05))
        c.save()
        c.beginPath()
        c.rect(cx - half, ry - bh / 2, half * 2, bh)
        c.clip()
        text(c, label, cx, ry + fs * 0.03, { size: fs, weight: 900, fam: 'kai', ls: fs * 0.12, color: lin(c, 0, ry - fs / 2, 0, ry + fs / 2, [GOLD_HI, GOLD]), stroke: shade(acc, -0.55), sw: fs * 0.08 })
        c.restore()
        c.restore()
      }
      // —— 金粉上飘（合批） ——
      const kD = m.k(1, 0.8)
      if (kD > 0) {
        c.save()
        c.globalAlpha = m.A * kD * 0.85
        c.beginPath()
        for (let i = 0; i < 46; i++) {
          const p = fract(m.t * (0.05 + hash(i, 21) * 0.06) + hash(i, 22))
          const px = w * (0.15 + hash(i, 23) * 0.7) + Math.sin(m.t * 0.8 + i) * u * 1.5
          const py = h * (0.95 - p * 0.8)
          const pr = u * (0.18 + hash(i, 24) * 0.32) * Math.sin(p * Math.PI)
          if (pr <= 0.2) continue
          c.moveTo(px + pr, py)
          c.arc(px, py, pr, 0, TAU)
        }
        c.fillStyle = '#FFE08A'
        c.fill()
        c.restore()
      }
    }
  }),

  motion({
    id: 'bd-photo-line',
    name: '成长照片墙',
    cat: 'birthday',
    sec: 8,
    build: 2,
    note: '成长照片墙：画面上方一根麻绳微微下垂、绳上缠着一串暖黄小灯泡依次亮起，几张拍立得照片按时间顺序从上方掉下来、被小木夹夹在绳上来回晃几下停住，每张底边手写年龄/年份；照片可以换成自己的（不选图时是带色调的占位图），下方一行手写标题。成长回顾、一岁到十八岁、周年纪念、生日 vlog 片头用',
    params: [
      P.image('img1', '照片 1'),
      P.image('img2', '照片 2'),
      P.image('img3', '照片 3'),
      P.image('img4', '照片 4'),
      P.text('caps', '照片说明（分号分隔，最多 4 张）', '1 岁；6 岁；12 岁；18 岁'),
      P.text('text', '标题', '小满的 18 年'),
      P.accent('#FFB020')
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#FFB020')
      const caps = items(m.s('caps'), 4)
      const n = Math.max(2, caps.length)
      const kL = m.k(0, 0.7, E.io2)
      if (kL <= 0) return
      // 竖屏超过 2 张时分两根绳，照片才够大
      const rows = m.P && n > 2 ? 2 : 1
      const per = Math.ceil(n / rows)
      const cw = m.P ? Math.min((z.W / per) * 0.8, w * 0.4) : Math.min((z.W / per) * 0.66, h * 0.3)
      const chh = cw * 1.2
      const y0 = m.P ? h * 0.16 : h * 0.17
      const rowGap = chh + u * 9
      const sag = m.P ? h * 0.03 : h * 0.07
      const xa = z.L - u * 2
      const xb = z.R + u * 2
      const ropeY = (x: number, r: number): number => {
        const q = (x - (xa + xb) / 2) / ((xb - xa) / 2)
        return y0 + r * rowGap + sag * (1 - q * q)
      }
      c.save()
      c.globalAlpha = m.A
      c.lineCap = 'round'
      for (let r = 0; r < rows; r++) {
        // 麻绳（从左往右拉出来）
        const kr = r ? m.k(0.3, 0.7, E.io2) : kL
        if (kr <= 0) continue
        const xe = lerp(xa, xb, kr)
        for (const [col, lw] of [
          ['rgba(40,24,10,0.45)', u * 0.7],
          ['#C9A06A', u * 0.38]
        ] as Array<[string, number]>) {
          c.beginPath()
          for (let i = 0; i <= 40; i++) {
            const x = lerp(xa, xe, i / 40)
            if (i) c.lineTo(x, ropeY(x, r))
            else c.moveTo(x, ropeY(x, r))
          }
          c.strokeStyle = col
          c.lineWidth = Math.max(1, lw)
          c.stroke()
        }
        // 串灯：灯泡挂在绳下，依次亮
        const nb = m.P ? 9 : 14
        for (let i = 0; i < nb; i++) {
          const x = lerp(xa, xb, (i + 0.5) / nb)
          if (x > xe) continue
          const y = ropeY(x, r) + u * 1.6
          const on = clamp((m.T - 0.4 - r * 0.3 - i * 0.06) / 0.2) * (0.75 + 0.25 * Math.sin(m.t * 3 + i * 1.7 + r))
          line(c, x, ropeY(x, r), x, y - u * 0.6, 'rgba(60,50,40,0.8)', Math.max(1, u * 0.18))
          if (on > 0) {
            c.save()
            c.globalCompositeOperation = 'lighter'
            glow(c, x, y + u * 0.4, u * 4.2, '#FFC861', 0.4 * on)
            c.restore()
          }
          c.beginPath()
          c.ellipse(x, y + u * 0.4, u * 0.55, u * 0.85, 0, 0, TAU)
          c.fillStyle = on > 0 ? mixColor('#8A7A5A', '#FFF3C4', on) : '#8A7A5A'
          c.fill()
        }
      }
      // 拍立得
      for (let i = 0; i < n; i++) {
        const t0 = 0.6 + i * 0.3
        const kd = m.k(t0, 0.45, E.in3)
        if (kd <= 0) continue
        const r = Math.floor(i / per)
        const j = i - r * per
        const cnt = Math.min(per, n - r * per)
        const px = w / 2 + (j - (cnt - 1) / 2) * ((xb - xa) / per) + (hash(i, 31) - 0.5) * cw * 0.15
        const py = ropeY(px, r)
        const age = Math.max(0, m.T - t0 - 0.45)
        const ang = (hash(i, 32) - 0.5) * 0.14 + Math.sin(age * 7) * 0.22 * Math.exp(-age * 2.4) * (kd >= 1 ? 1 : 0) + Math.sin(m.t * 1.1 + i * 2) * 0.012
        c.save()
        c.translate(px, py - (1 - kd) * h * 0.45)
        c.rotate(ang)
        // 卡片
        const cy0 = u * 0.6
        shadow(c, 'rgba(0,0,0,0.38)', u * 2.2, u * 0.9)
        fillRR(c, -cw / 2, cy0, cw, chh, u * 0.35, '#FBF8F1')
        noShadow(c)
        const mg = cw * 0.065
        photo(c, m.s(`img${i + 1}`), -cw / 2 + mg, cy0 + mg, cw - mg * 2, cw - mg * 2, u * 0.2, 200 + i * 45)
        c.fillStyle = lin(c, -cw / 2, cy0, cw / 2, cy0 + cw, ['rgba(255,255,255,0.14)', 'rgba(255,255,255,0)', 'rgba(0,0,0,0.08)'])
        c.fillRect(-cw / 2 + mg, cy0 + mg, cw - mg * 2, cw - mg * 2)
        const cap = caps[i] ?? ''
        if (cap) text(c, cap, 0, cy0 + cw + (chh - cw) * 0.42, { size: cw * 0.13, weight: 800, fam: 'hand', color: '#2E2A26', maxW: cw * 0.86 })
        // 木夹
        fillRR(c, -cw * 0.055, -u * 1.4, cw * 0.11, u * 3.6, u * 0.3, lin(c, -cw * 0.055, 0, cw * 0.055, 0, ['#D9AE78', '#B88850']))
        line(c, -cw * 0.055, u * 0.3, cw * 0.055, u * 0.3, 'rgba(90,70,50,0.6)', Math.max(1, u * 0.12))
        c.restore()
      }
      // 标题
      const kt = m.k(0.6 + n * 0.3 + 0.2, 0.6, E.out3)
      const title = m.s('text')
      if (kt > 0 && title) {
        const ty = y0 + (rows - 1) * rowGap + sag + u * 3 + chh + (m.P ? u * 10 : u * 9)
        const ts = m.P ? u * 9 : u * 8
        text(c, title, w / 2, ty + (1 - kt) * u * 3, { size: ts, weight: 700, fam: 'hand', color: '#FFFFFF', a: kt, maxW: z.W, stroke: rgba('#000000', 0.35), sw: ts * 0.1, shadow: HALO, blur: u * 2 })
        const tw = Math.min(z.W, measure(c, title, { size: ts, weight: 700, fam: 'hand' }))
        line(c, w / 2 - (tw / 2) * kt, ty + ts * 0.62, w / 2 + (tw / 2) * kt, ty + ts * 0.62, rgba(acc, 0.9), Math.max(2, ts * 0.07))
      }
      c.restore()
    }
  }),

  motion({
    id: 'bd-cupcake',
    name: '杯子蛋糕',
    cat: 'birthday',
    sec: 7,
    build: 2.6,
    note: '杯子蛋糕：带褶皱的条纹纸杯先弹出来，奶油一圈圈从下往上挤上去（每圈 Q 弹一下），彩色糖针从天上落下粘在奶油上，最后一颗樱桃「啪」地掉在顶上压一下再弹起；旁边（竖屏在下方）手写体祝福语和日期依次出现，周围小星星闪。甜品店、宝宝生日、可爱风祝福、下午茶 vlog 用',
    params: [P.text('text', '祝福语', 'Sweet Birthday'), P.text('sub', '副文字', '2026.10.03 · 小满'), P.color('frost', '奶油色', '#FFC7DD'), P.accent('#FF5C8A')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#FF5C8A')
      const frost = m.col('frost', '#FFC7DD')
      const S = m.P ? w * 0.56 : h * 0.54
      const cx = m.P ? w / 2 : w * 0.31
      const by = m.P ? h * 0.58 : h * 0.8
      const kW = m.k(0, 0.55, E.outBack)
      if (kW <= 0) return
      c.save()
      c.globalAlpha = m.A
      glow(c, cx, by - S * 0.5, S * 0.85, '#FFE7A0', 0.22 * clamp(kW))
      // 纸杯
      const wh = S * 0.36
      const tw = S * 0.62
      const bw = tw * 0.76
      const ty = by - wh
      c.save()
      c.translate(cx, by)
      c.scale(clamp(kW, 0, 1.2), kW)
      c.translate(-cx, -by)
      const np = 11
      for (let j = 0; j < np; j++) {
        const a0 = j / np
        const a1 = (j + 1) / np
        c.beginPath()
        c.moveTo(cx - tw / 2 + tw * a0, ty)
        c.lineTo(cx - tw / 2 + tw * a1, ty)
        c.lineTo(cx - bw / 2 + bw * a1, by)
        c.lineTo(cx - bw / 2 + bw * a0, by)
        c.closePath()
        c.fillStyle = j % 2 ? acc : shade(acc, 0.35)
        c.fill()
      }
      c.beginPath()
      c.moveTo(cx - tw / 2, ty)
      c.lineTo(cx + tw / 2, ty)
      c.lineTo(cx + bw / 2, by)
      c.lineTo(cx - bw / 2, by)
      c.closePath()
      c.fillStyle = lin(c, cx - tw / 2, 0, cx + tw / 2, 0, ['rgba(0,0,0,0.25)', 'rgba(255,255,255,0.12)', 'rgba(0,0,0,0.05)', 'rgba(0,0,0,0.3)'])
      c.fill()
      // 杯底一点圆
      c.beginPath()
      c.ellipse(cx, by, bw / 2, S * 0.025, 0, 0, Math.PI)
      c.fillStyle = shade(acc, -0.3)
      c.fill()
      c.restore()
      // 蛋糕顶
      c.beginPath()
      c.ellipse(cx, ty, tw * 0.52, S * 0.05, 0, 0, TAU)
      c.fillStyle = '#C98B55'
      c.fill()
      // 奶油：4 圈，从下往上挤
      const tiers = 4
      const tier = (j: number): { y: number; rx: number; ry: number } => ({
        y: ty - S * (0.035 + j * 0.105),
        rx: tw * 0.56 * (1 - j * 0.21),
        ry: S * 0.085 * (1 - j * 0.12)
      })
      let topY = ty
      for (let j = 0; j < tiers; j++) {
        const kj = m.k(0.45 + j * 0.2, 0.4, E.outBack)
        if (kj <= 0) break
        const { y, rx, ry } = tier(j)
        c.save()
        c.translate(cx, y + ry)
        c.scale(kj, clamp(kj * 1.2, 0, 1.15))
        c.beginPath()
        for (let i = 0; i <= 48; i++) {
          const a = (i / 48) * TAU
          const wob = 1 + 0.045 * Math.sin(a * 9 + j)
          const px = Math.cos(a) * rx * wob
          const py = -ry + Math.sin(a) * ry * wob
          if (i) c.lineTo(px, py)
          else c.moveTo(px, py)
        }
        c.closePath()
        c.fillStyle = radial(c, -rx * 0.3, -ry * 1.5, ry * 0.2, rx * 1.15, [shade(frost, 0.45), frost, shade(frost, -0.22)])
        c.fill()
        c.beginPath()
        c.ellipse(-rx * 0.28, -ry * 1.45, rx * 0.32, ry * 0.25, -0.15, Math.PI * 1.05, Math.PI * 1.85)
        c.strokeStyle = 'rgba(255,255,255,0.6)'
        c.lineWidth = Math.max(1.5, ry * 0.16)
        c.lineCap = 'round'
        c.stroke()
        c.restore()
        topY = y - ry * 0.6
      }
      // 尖顶小卷
      const kTip = m.k(1.3, 0.35, E.outBack)
      if (kTip > 0) {
        const r0 = tier(tiers - 1).rx * 0.55
        c.save()
        c.translate(cx, topY + S * 0.01)
        c.scale(kTip, kTip)
        c.beginPath()
        c.moveTo(-r0, 0)
        c.quadraticCurveTo(-r0 * 0.5, -r0 * 1.4, r0 * 0.35, -r0 * 1.5)
        c.quadraticCurveTo(r0 * 0.1, -r0 * 0.9, r0, 0)
        c.closePath()
        c.fillStyle = lin(c, -r0, -r0 * 1.5, r0, 0, [shade(frost, 0.4), frost, shade(frost, -0.2)])
        c.fill()
        c.restore()
        topY -= r0 * 1.2 * kTip
      }
      // 糖针：落下后粘在奶油上（同色合批）
      for (let ci = 0; ci < CANDY.length; ci++) {
        c.beginPath()
        for (let i = ci; i < 34; i += CANDY.length) {
          const j = Math.floor(hash(i, 41) * tiers)
          if (m.T < 0.45 + j * 0.2 + 0.3) continue
          const tl = 1.4 + hash(i, 42) * 0.7
          const { y, rx, ry } = tier(j)
          // 只撒在每圈露在前面的下半圈上（上半圈被上一层奶油挡住）
          const a = Math.PI * (0.08 + hash(i, 43) * 0.84)
          const rr0 = 0.3 + hash(i, 44) * 0.55
          const sx = cx + Math.cos(a) * rx * rr0
          const sy = y + Math.sin(a) * ry * rr0
          const fall = clamp((tl - m.T) / 0.5)
          if (fall >= 1) continue
          const yy = sy - fall * fall * S * 0.9
          const rot = hash(i, 45) * Math.PI + fall * 6
          const L = S * 0.018
          c.moveTo(sx - Math.cos(rot) * L, yy - Math.sin(rot) * L)
          c.lineTo(sx + Math.cos(rot) * L, yy + Math.sin(rot) * L)
        }
        c.strokeStyle = CANDY[ci]
        c.lineWidth = Math.max(1.5, S * 0.014)
        c.lineCap = 'round'
        c.stroke()
      }
      // 樱桃
      const kc = m.k(2, 0.5, E.outBack)
      if (kc > 0) {
        const cr = S * 0.07
        const cy2 = topY - cr * 0.65 - (1 - kc) * S * 0.9
        const sq = m.T < 2.5 ? 1 : 1 + Math.sin((m.T - 2.5) * 22) * 0.08 * Math.exp(-(m.T - 2.5) * 6)
        c.save()
        c.translate(cx, cy2 + cr)
        c.scale(1 / sq, sq)
        c.beginPath()
        c.moveTo(cr * 0.1, -cr * 1.8)
        c.bezierCurveTo(cr * 0.3, -cr * 2.6, cr * 1.1, -cr * 2.9, cr * 1.4, -cr * 3)
        c.strokeStyle = '#3F6B2A'
        c.lineWidth = Math.max(1.5, cr * 0.16)
        c.lineCap = 'round'
        c.stroke()
        dot(c, 0, -cr, cr, radial(c, -cr * 0.35, -cr * 1.4, cr * 0.1, cr * 1.2, ['#FF7A8A', '#D7132E', '#7A0617']))
        c.beginPath()
        c.ellipse(-cr * 0.38, -cr * 1.38, cr * 0.18, cr * 0.28, -0.6, 0, TAU)
        c.fillStyle = 'rgba(255,255,255,0.7)'
        c.fill()
        c.restore()
      }
      // 星星
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI * (0.15 + hash(i, 46) * 0.7)
        const r = S * (0.55 + hash(i, 47) * 0.25)
        const k = Math.max(0, Math.sin(m.t * 2.6 + i * 1.9))
        twinkle(c, cx + Math.cos(a) * r * (i % 2 ? -1 : 1), by - S * 0.55 + Math.sin(a) * r * 0.6, S * 0.04 * k * clamp(m.k(1.5, 0.5)), i % 2 ? '#FFFFFF' : '#FFE08A')
      }
      // 文案
      const kt = m.k(2.3, 0.6, E.out3)
      const title = m.s('text')
      if (kt > 0 && title) {
        const tx = m.P ? w / 2 : w * 0.67
        const tyy = m.P ? by + S * 0.32 : h * 0.47
        const maxW = m.P ? z.W : w * 0.44
        const fs0 = m.P ? u * 12 : u * 12
        const fs = Math.min(fs0, (fs0 * maxW) / Math.max(1, measure(c, title, { size: fs0, weight: 700, fam: 'script' })))
        text(c, title, tx, tyy + (1 - kt) * u * 3, { size: fs, weight: 700, fam: 'script', color: '#FFFFFF', stroke: acc, sw: fs * 0.12, a: kt, shadow: HALO, blur: u * 2 })
        const sub = m.s('sub')
        if (sub) {
          const k2 = m.k(2.6, 0.5)
          text(c, sub, tx, tyy + fs * 0.85, { size: fs * 0.3, weight: 800, fam: 'round', color: CREAM, a: k2, ls: fs * 0.03, shadow: HALO, blur: u * 1.5, maxW })
        }
      }
      c.restore()
    }
  }),

  motion({
    id: 'bd-champagne-toast',
    name: '香槟碰杯',
    cat: 'birthday',
    sec: 7,
    build: 1.6,
    note: '香槟碰杯：两支高脚香槟杯从左右两边斜着滑进来，在画面中间「叮」地碰杯——碰撞点炸出一圈金色火花和两道声波圈，杯子轻轻弹开再停住；杯里的香槟液面始终保持水平（杯子倾斜时液面跟着晃），细密气泡从杯底一串串往上冒，碰杯时溅出几滴酒花；下方衬线金字祝酒词和小字。生日晚宴、成人礼、周年庆、跨年举杯用',
    params: [P.text('text', '祝酒词', 'Cheers to 18!'), P.text('sub', '小字', '愿你永远闪闪发光'), P.accent('#F5C451')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', GOLD)
      const S = m.P ? h * 0.3 : h * 0.48
      const cx = w / 2
      const by = m.P ? h * 0.56 : h * 0.68
      const kIn = m.k(0, 0.85, E.out3)
      if (kIn <= 0) return
      const tc = 0.85
      const dt = m.T - tc
      const ang = lerp(-0.05, 0.3, kIn)
      const recoil = dt > 0 ? Math.max(0, Math.sin(dt * 12)) * Math.exp(-dt * 5) * S * 0.05 : 0
      const sway = Math.sin(m.t * 1.2) * 0.015
      const rimW = S * 0.12
      const D = Math.sin(ang) * S + rimW * Math.cos(ang) * 0.98 + (1 - kIn) * w * 0.45 + recoil
      const liq = acc
      // 一支杯子（本地坐标：杯底在原点，向上为负）
      const bowl = (): void => {
        c.beginPath()
        c.moveTo(-S * 0.02, -S * 0.44)
        c.bezierCurveTo(-S * 0.08, -S * 0.5, -rimW, -S * 0.72, -rimW, -S)
        c.lineTo(rimW, -S)
        c.bezierCurveTo(rimW, -S * 0.72, S * 0.08, -S * 0.5, S * 0.02, -S * 0.44)
        c.closePath()
      }
      const flute = (sd: number): void => {
        const a = sd * (ang + sway * sd)
        c.save()
        c.translate(cx - sd * D, by)
        c.rotate(a)
        // 底座 + 杯脚
        c.beginPath()
        c.ellipse(0, 0, S * 0.15, S * 0.03, 0, 0, TAU)
        c.fillStyle = 'rgba(255,255,255,0.22)'
        c.fill()
        c.strokeStyle = 'rgba(255,255,255,0.75)'
        c.lineWidth = Math.max(1, S * 0.008)
        c.stroke()
        fillRR(c, -S * 0.009, -S * 0.45, S * 0.018, S * 0.45, S * 0.009, 'rgba(255,255,255,0.55)')
        // 酒液：在杯身里裁出一块，液面在世界坐标里保持水平
        const yl = -S * 0.86
        const tn = Math.tan(-a)
        c.save()
        bowl()
        c.clip()
        c.beginPath()
        c.moveTo(-S * 0.3, yl - S * 0.3 * tn)
        c.lineTo(S * 0.3, yl + S * 0.3 * tn)
        c.lineTo(S * 0.3, 0)
        c.lineTo(-S * 0.3, 0)
        c.closePath()
        c.fillStyle = lin(c, 0, -S, 0, -S * 0.45, [rgba(shade(liq, 0.35), 0.92), rgba(liq, 0.9), rgba(shade(liq, -0.3), 0.95)])
        c.fill()
        // 液面一条亮线
        line(c, -S * 0.3, yl - S * 0.3 * tn, S * 0.3, yl + S * 0.3 * tn, 'rgba(255,255,240,0.8)', Math.max(1, S * 0.008))
        // 气泡（合批）
        c.beginPath()
        for (let i = 0; i < 26; i++) {
          const col = hash(i, 51 + sd)
          const p = fract(m.t * (0.35 + hash(i, 52) * 0.4) + hash(i, 53 + sd))
          const bx = (col - 0.5) * rimW * 1.2 * (0.3 + p * 0.7) + Math.sin(m.t * 4 + i) * S * 0.004
          const byy = lerp(-S * 0.47, -S * 0.86, p)
          const br = S * (0.004 + hash(i, 54) * 0.006) * (0.6 + p * 0.6)
          c.moveTo(bx + br, byy)
          c.arc(bx, byy, br, 0, TAU)
        }
        c.fillStyle = 'rgba(255,255,235,0.75)'
        c.fill()
        c.restore()
        // 玻璃
        bowl()
        c.fillStyle = 'rgba(255,255,255,0.08)'
        c.fill()
        c.strokeStyle = 'rgba(255,255,255,0.8)'
        c.lineWidth = Math.max(1.2, S * 0.008)
        c.stroke()
        c.beginPath()
        c.moveTo(-rimW * 0.62, -S * 0.95)
        c.bezierCurveTo(-rimW * 0.62, -S * 0.75, -S * 0.05, -S * 0.56, -S * 0.03, -S * 0.5)
        c.strokeStyle = 'rgba(255,255,255,0.55)'
        c.lineWidth = Math.max(1.5, S * 0.014)
        c.lineCap = 'round'
        c.stroke()
        c.beginPath()
        c.ellipse(0, -S, rimW, S * 0.012, 0, 0, TAU)
        c.strokeStyle = 'rgba(255,255,255,0.85)'
        c.lineWidth = Math.max(1, S * 0.007)
        c.stroke()
        c.restore()
      }
      c.save()
      c.globalAlpha = m.A * clamp(kIn * 1.5)
      glow(c, cx, by - S * 0.7, S * 0.9, acc, 0.18 * kIn)
      flute(1)
      flute(-1)
      // 碰杯：火花 + 声波圈 + 酒花
      const hx = cx
      const hy = by - Math.cos(ang) * S + rimW * Math.sin(ang)
      if (dt > 0 && dt < 0.7) {
        const q = dt / 0.7
        c.save()
        c.globalCompositeOperation = 'lighter'
        glow(c, hx, hy, S * 0.35 * (0.4 + q), '#FFF4C8', 0.8 * (1 - q))
        c.restore()
        c.beginPath()
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * TAU + hash(i, 55) * 0.3
          const r0 = S * (0.04 + E.out3(q) * 0.22) * (0.7 + hash(i, 56) * 0.6)
          const r1 = r0 + S * 0.06 * (1 - q)
          c.moveTo(hx + Math.cos(a) * r0, hy + Math.sin(a) * r0)
          c.lineTo(hx + Math.cos(a) * r1, hy + Math.sin(a) * r1)
        }
        c.strokeStyle = rgba('#FFE7A0', 1 - q)
        c.lineWidth = Math.max(1.5, S * 0.012)
        c.lineCap = 'round'
        c.stroke()
        for (let j = 0; j < 2; j++) {
          const qq = clamp(q * 1.4 - j * 0.25)
          if (qq <= 0 || qq >= 1) continue
          c.beginPath()
          c.arc(hx, hy, S * (0.1 + qq * 0.4), 0, TAU)
          c.strokeStyle = rgba('#FFFFFF', 0.6 * (1 - qq))
          c.lineWidth = Math.max(1, S * 0.008)
          c.stroke()
        }
      }
      if (dt > 0 && dt < 1.2) {
        c.beginPath()
        for (let i = 0; i < 14; i++) {
          const vx = (hash(i, 57) - 0.5) * S * 1.1
          const vy = -S * (0.5 + hash(i, 58) * 0.6)
          const px = hx + vx * dt
          const py = hy + vy * dt + S * 1.6 * dt * dt
          const pr = S * (0.006 + hash(i, 59) * 0.008) * (1 - dt / 1.2)
          c.moveTo(px + pr, py)
          c.arc(px, py, pr, 0, TAU)
        }
        c.fillStyle = rgba(shade(acc, 0.3), 0.9)
        c.fill()
      }
      c.restore()
      // 祝酒词
      const kt = m.k(1.2, 0.7, E.out3)
      const title = m.s('text')
      if (kt > 0 && title) {
        const ty = by + S * (m.P ? 0.2 : 0.16)
        const fs0 = m.P ? u * 10 : u * 8.5
        const fs = Math.min(fs0, (fs0 * z.W * 0.8) / Math.max(1, measure(c, title, { size: fs0, weight: 700, fam: 'serif', italic: true })))
        text(c, title, cx, ty + (1 - kt) * u * 3, { size: fs, weight: 700, fam: 'serif', italic: true, color: lin(c, 0, ty - fs / 2, 0, ty + fs / 2, ['#FFF6D8', acc, shade(acc, -0.25)]), a: kt * m.A, shadow: HALO, blur: u * 2.5 })
        const sub = m.s('sub')
        if (sub) text(c, sub, cx, ty + fs * 0.9, { size: fs * 0.36, weight: 600, fam: 'serif', color: CREAM, ls: fs * 0.08, a: m.k(1.5, 0.6) * m.A, shadow: HALO, blur: u * 1.5, maxW: z.W })
      }
    }
  }),

  motion({
    id: 'bd-midnight-clock',
    name: '零点生日钟',
    cat: 'birthday',
    sec: 10,
    build: 1,
    note: '零点倒计时：一面深蓝表盘金色表圈的罗马数字挂钟，指针停在 23:59 附近，秒针一格一格走向 12，表盘中央巨大的金色倒数数字每秒冲出来一次（5、4、3、2、1），表盘下方小字显示 23:59:5X；三根指针在 12 点重合的瞬间表盘闪白、背后旋转的金色光芒展开、彩屑落下，倒数数字换成「生日快乐」。零点庆生、生日当天第一秒、倒数惊喜用',
    params: [P.text('text', '零点后大字', '生日快乐'), P.text('sub', '副字', 'HAPPY BIRTHDAY'), P.num('count', '倒数秒数', 5, 3, 10, 1), P.accent('#F5C451')],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', GOLD)
      const kIn = m.k(0, 0.6, E.outBack)
      if (kIn <= 0) return
      const N = Math.round(clamp(m.n('count', 5), 3, 10))
      const t0 = 0.7
      const rem = Math.max(0, N - Math.max(0, m.T - t0))
      const hit = m.T - t0 - N
      const cx = w / 2
      const cy = m.P ? h * 0.4 : h * 0.45
      const R = m.P ? w * 0.34 : h * 0.3
      const secs = 86400 - Math.ceil(rem - 1e-6)
      // 零点后的光芒与彩屑（在钟后面）
      if (hit > 0) {
        const kr = E.out3(clamp(hit / 0.8))
        c.save()
        c.globalAlpha = m.A * kr * 0.55
        c.globalCompositeOperation = 'lighter'
        c.beginPath()
        const nr = 16
        for (let i = 0; i < nr; i++) {
          const a = (i / nr) * TAU + m.t * 0.15
          c.moveTo(cx, cy)
          c.arc(cx, cy, R * (1.25 + kr * 0.9), a, a + (TAU / nr) * 0.45)
          c.closePath()
        }
        c.fillStyle = radial(c, cx, cy, R * 0.6, R * 2.2, [rgba(acc, 0.55), rgba(acc, 0)])
        c.fill()
        c.restore()
      }
      c.save()
      c.globalAlpha = m.A * clamp(kIn)
      c.translate(cx, cy)
      c.scale(kIn, kIn)
      // 表圈
      shadow(c, 'rgba(0,0,0,0.5)', R * 0.15, R * 0.04)
      dot(c, 0, 0, R * 1.08, lin(c, -R, -R, R, R, ['#FFF1B8', acc, '#8C5E14', acc]))
      noShadow(c)
      dot(c, 0, 0, R * 0.98, radial(c, 0, -R * 0.3, R * 0.1, R * 1.1, ['#1F2A55', '#121838', '#0A0E24']))
      c.lineWidth = Math.max(1, R * 0.012)
      c.strokeStyle = rgba(acc, 0.6)
      c.beginPath()
      c.arc(0, 0, R * 0.92, 0, TAU)
      c.stroke()
      // 刻度（合批：小刻度一笔、大刻度一笔）
      for (const major of [false, true]) {
        c.beginPath()
        for (let i = 0; i < 60; i++) {
          if ((i % 5 === 0) !== major) continue
          const a = (i / 60) * TAU - Math.PI / 2
          const r0 = R * (major ? 0.8 : 0.86)
          c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0)
          c.lineTo(Math.cos(a) * R * 0.91, Math.sin(a) * R * 0.91)
        }
        c.strokeStyle = major ? acc : 'rgba(255,255,255,0.45)'
        c.lineWidth = Math.max(1, R * (major ? 0.022 : 0.008))
        c.lineCap = 'butt'
        c.stroke()
      }
      const ROM = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI']
      ROM.forEach((s, i) => {
        const a = (i / 12) * TAU - Math.PI / 2
        text(c, s, Math.cos(a) * R * 0.66, Math.sin(a) * R * 0.66, { size: R * (i % 3 ? 0.11 : 0.15), weight: 600, fam: 'serif', color: i ? 'rgba(255,240,210,0.85)' : acc })
      })
      // 倒数大字 / 零点大字（压在指针上面，保证读得清）
      const bigText = (): void => {
        if (hit <= 0) {
          if (m.T > t0) {
            const ph = fract(m.T - t0)
            const num = String(Math.ceil(rem - 1e-6) || 1)
            const sc = 1 + (1 - E.out3(clamp(ph / 0.35))) * 0.6
            const a = clamp(ph / 0.12) * (1 - clamp((ph - 0.75) / 0.25))
            c.save()
            c.scale(sc, sc)
            text(c, num, 0, R * 0.04, { size: R * 0.95, weight: 900, fam: 'num', color: lin(c, 0, -R * 0.45, 0, R * 0.45, ['#FFF6D8', acc, shade(acc, -0.3)]), a: a * 0.92, stroke: 'rgba(0,0,0,0.35)', sw: R * 0.03 })
            c.restore()
          }
        } else {
          const kz = E.outBack(clamp(hit / 0.6))
          const title = m.s('text') || '生日快乐'
          const fs0 = R * 0.42
          const fs = Math.min(fs0, (fs0 * R * 1.3) / Math.max(1, measure(c, title, { size: fs0, weight: 900, fam: 'kai' })))
          c.save()
          c.scale(kz, kz)
          text(c, title, 0, R * 0.02, { size: fs, weight: 900, fam: 'kai', color: lin(c, 0, -fs / 2, 0, fs / 2, ['#FFF6D8', acc]), stroke: '#0A0E24', sw: fs * 0.14 })
          c.restore()
        }
      }
      // 数字小窗
      const dig = `${String(Math.floor(secs / 3600) % 24).padStart(2, '0')}:${String(Math.floor(secs / 60) % 60).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`
      fillRR(c, -R * 0.26, R * 0.36, R * 0.52, R * 0.15, R * 0.04, 'rgba(0,0,0,0.45)')
      text(c, dig, 0, R * 0.435, { size: R * 0.09, weight: 700, fam: 'mono', color: hit > 0 ? acc : 'rgba(255,255,255,0.85)', ls: R * 0.005 })
      // 指针
      const sa = (secs / 60) * TAU - Math.PI / 2
      const ma = ((secs / 3600) % 1) * TAU - Math.PI / 2
      const ha = ((secs / 43200) % 1) * TAU - Math.PI / 2
      const hand = (a: number, len: number, back: number, wid: number, col: string): void => {
        c.save()
        c.rotate(a + Math.PI / 2)
        c.beginPath()
        c.moveTo(-wid, back)
        c.lineTo(-wid * 0.35, -len)
        c.lineTo(wid * 0.35, -len)
        c.lineTo(wid, back)
        c.closePath()
        shadow(c, 'rgba(0,0,0,0.45)', R * 0.03, R * 0.015)
        c.fillStyle = col
        c.fill()
        noShadow(c)
        c.restore()
      }
      hand(ha, R * 0.48, R * 0.08, R * 0.035, acc)
      hand(ma, R * 0.72, R * 0.1, R * 0.025, '#FFF1B8')
      // 秒针：每秒一跳，带一点回弹
      const tick = m.T > t0 && hit <= 0 ? E.outBack(clamp(fract(m.T - t0) / 0.15)) : 1
      hand(sa - (1 - tick) * (TAU / 60), R * 0.84, R * 0.2, R * 0.01, '#FF4D5E')
      dot(c, 0, 0, R * 0.045, '#FF4D5E')
      dot(c, 0, 0, R * 0.02, '#FFF1B8')
      bigText()
      // 零点闪白
      if (hit > 0 && hit < 0.5) {
        dot(c, 0, 0, R * 0.98, rgba('#FFFFFF', 0.7 * (1 - hit / 0.5)))
      }
      c.restore()
      if (hit > 0) {
        const sub = m.s('sub')
        const ks = m.k(t0 + N + 0.4, 0.6, E.out3)
        if (sub) text(c, sub, cx, cy + R * 1.08 * kIn + R * 0.28, { size: R * 0.13, weight: 800, fam: 'en', color: '#FFFFFF', ls: R * 0.03, a: ks * m.A, shadow: HALO, blur: u * 2 })
        confettiFall(c, 60, 0, -h * 0.3, w, h * 1.3, hit + 3, u * 1.4, 61, CANDY, m.A * clamp(hit / 0.4))
      }
    }
  }),

  motion({
    id: 'bd-danmaku-wishes',
    name: '弹幕祝福',
    cat: 'birthday',
    sec: 10,
    build: 1,
    note: '直播间式弹幕祝福：画面上半部分几条弹幕轨道，一条条祝福从右往左飘过（每条带彩色圆头像和昵称首字，速度各不相同），偶尔飘过一条金边「贵宾」弹幕带小皇冠；右下角一个毛玻璃计数胶囊「收到祝福 1,314 条」数字不停往上跳，上方一串彩色小爱心像点赞一样往上飘。生日直播、粉丝祝福、群友祝福合集用',
    params: [
      P.text('text', '弹幕（分号分隔）', '生日快乐！；祝小满 18 岁快乐；永远年轻 永远热泪盈眶；蛋糕分我一块；前排送上祝福；生快生快；岁岁平安 年年有今朝；要一直开心呀；许的愿都会实现'),
      P.text('label', '计数文字', '收到祝福'),
      P.num('base', '起始条数', 1314, 0, 99999, 1),
      P.accent('#FF5C8A')
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#FF5C8A')
      const list = items(m.s('text'), 16)
      const kIn = m.k(0, 0.4)
      if (kIn <= 0 || !list.length) return
      const lanes = m.P ? 6 : 5
      const top = m.P ? h * 0.14 : h * 0.1
      const fs = m.P ? u * 4.4 : u * 3.6
      const ph = fs * 1.9
      const laneH = ph * 1.32
      const tws = list.map((s) => measure(c, s, { size: fs, weight: 700, fam: 'sans' }))
      // 每条轨道匀速，按上一条的长度排下一条的出发时间，保证同轨不重叠
      type Shot = { k: number; ts: number; lane: number; speed: number }
      const shots: Shot[] = []
      for (let L = 0; L < lanes; L++) {
        const speed = (w + u * 30) / (5.4 + hash(L, 78) * 1.6)
        let ts = 0.1 + hash(L, 77) * 1.4
        for (let j = 0; ts <= m.t && j < 400; j++) {
          const k = j * lanes + L
          const vip = hash(k, 72) < 0.16
          const pw = tws[k % list.length] + ph * 1.35 + (vip ? fs * 1.4 : 0)
          const x = w + u * 2 - (m.t - ts) * speed
          if (x + pw > 0) shots.push({ k, ts, lane: L, speed })
          ts += (pw + u * (6 + hash(k, 79) * 18)) / speed
        }
      }
      c.save()
      c.globalAlpha = m.A * kIn
      for (const { k, ts, lane, speed } of shots) {
        const s = list[k % list.length]
        const vip = hash(k, 72) < 0.16
        const tw = tws[k % list.length]
        const pw = tw + ph * 1.35 + (vip ? fs * 1.4 : 0)
        const x = w + u * 2 - (m.t - ts) * speed
        const y = top + lane * laneH
        // 底 + 头像
        fillRR(c, x, y, pw, ph, ph / 2, vip ? lin(c, x, 0, x + pw, 0, [rgba(shade(GOLD, -0.35), 0.82), 'rgba(40,24,6,0.7)']) : 'rgba(12,12,20,0.5)')
        if (vip) strokeRR(c, x + 0.5, y + 0.5, pw - 1, ph - 1, ph / 2, GOLD, Math.max(1.2, u * 0.25))
        const av = CANDY[k % CANDY.length]
        dot(c, x + ph / 2, y + ph / 2, ph * 0.38, av)
        text(c, String.fromCharCode(65 + (k % 26)), x + ph / 2, y + ph / 2 + fs * 0.03, { size: fs * 0.62, weight: 900, fam: 'en', color: '#FFFFFF' })
        let tx = x + ph * 1.02
        if (vip) {
          // 小皇冠
          const cx0 = tx + fs * 0.55
          const cy0 = y + ph / 2 + fs * 0.22
          const q = fs * 0.5
          c.beginPath()
          c.moveTo(cx0 - q, cy0)
          c.lineTo(cx0 - q, cy0 - q * 0.9)
          c.lineTo(cx0 - q * 0.45, cy0 - q * 0.35)
          c.lineTo(cx0, cy0 - q * 1.1)
          c.lineTo(cx0 + q * 0.45, cy0 - q * 0.35)
          c.lineTo(cx0 + q, cy0 - q * 0.9)
          c.lineTo(cx0 + q, cy0)
          c.closePath()
          c.fillStyle = GOLD
          c.fill()
          tx += fs * 1.4
        }
        text(c, s, tx, y + ph / 2 + fs * 0.04, { size: fs, weight: 700, fam: 'sans', align: 'left', color: vip ? '#FFE8A3' : '#FFFFFF', stroke: 'rgba(0,0,0,0.45)', sw: fs * 0.12 })
      }
      // 计数胶囊
      const kc = m.k(0.5, 0.5, E.outBack)
      if (kc > 0) {
        const label = m.s('label')
        const cnt = Math.round(m.n('base', 1314)) + Math.floor(Math.max(0, m.t - 0.5) * 23 + hash(Math.floor(m.t * 3), 75) * 4)
        const ns = cnt.toLocaleString('en-US')
        const cfs = m.P ? u * 4.2 : u * 3.4
        const lw = measure(c, label, { size: cfs * 0.8, weight: 700, fam: 'sans' })
        const nw = measure(c, ns, { size: cfs * 1.15, weight: 900, fam: 'num' })
        const bw = cfs * 2.6 + lw + nw + cfs * 1.6
        const bh = cfs * 2.4
        const bx = z.R - bw
        const byy = (m.P ? h * 0.74 : h * 0.84) - bh
        c.save()
        c.translate(bx + bw, byy + bh / 2)
        c.scale(kc, kc)
        c.translate(-(bx + bw), -(byy + bh / 2))
        glass(c, bx, byy, bw, bh, bh / 2, { a: 0.72 })
        const pulse = 1 + Math.max(0, Math.sin(m.t * 6)) * 0.12
        c.save()
        c.translate(bx + cfs * 1.35, byy + bh / 2)
        c.scale(pulse, pulse)
        heart(c, 0, 0, cfs * 1.25)
        c.fillStyle = acc
        c.fill()
        c.restore()
        text(c, label, bx + cfs * 2.5, byy + bh / 2, { size: cfs * 0.8, weight: 700, fam: 'sans', align: 'left', color: 'rgba(255,255,255,0.8)' })
        text(c, ns, bx + cfs * 2.5 + lw + cfs * 0.45, byy + bh / 2 + cfs * 0.04, { size: cfs * 1.15, weight: 900, fam: 'num', align: 'left', color: '#FFFFFF' })
        c.restore()
        // 点赞小爱心上飘
        for (let i = 0; i < 9; i++) {
          const p = fract(m.t * 0.42 + i / 9)
          const hx = bx + cfs * 1.35 + Math.sin(p * 7 + i * 2) * cfs * (0.6 + p * 1.2)
          const hy = byy - p * h * 0.22
          const hs = cfs * (0.7 + hash(i, 76) * 0.5) * (0.6 + 0.4 * Math.sin(clamp(p * 4) * Math.PI * 0.5))
          c.save()
          c.globalAlpha = m.A * kc * clamp(p * 8) * (1 - p)
          heart(c, hx, hy, hs)
          c.fillStyle = CANDY[i % CANDY.length]
          c.fill()
          c.restore()
        }
      }
      c.restore()
    }
  }),

  motion({
    id: 'bd-crown-star',
    name: '今日主角皇冠',
    cat: 'birthday',
    sec: 7,
    build: 1.6,
    note: '今日主角皇冠：一顶立体金皇冠（五个尖顶带珍珠、冠带上一排小珍珠和红蓝宝石）从天上转着掉下来，落在画面上方「咚」地压扁再弹起，背后金色光芒缓缓旋转展开，宝石和尖顶不时闪出星光；皇冠下面一条拱形缎带，文字沿着弧线排开写「今日主角」，底下一行英文小字。可以放在人物头顶；寿星登场、生日当天主角介绍、女王/国王风格开场用',
    params: [P.text('text', '缎带文字', '今日主角'), P.text('sub', '小字', 'BIRTHDAY QUEEN'), P.accent('#E0245E')],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', '#E0245E')
      const Cw = m.P ? w * 0.42 : h * 0.34
      const cx = w / 2
      const cy = m.P ? h * 0.27 : h * 0.36
      const kD = m.k(0.1, 0.55, E.in3)
      if (kD <= 0) return
      const tl = 0.65
      const dl = m.T - tl
      const sq = dl > 0 ? 1 + Math.sin(dl * 18) * 0.14 * Math.exp(-dl * 5) : 1
      const rot = (1 - kD) * 0.8 + (dl > 0 ? Math.sin(dl * 9) * 0.06 * Math.exp(-dl * 4) : 0)
      c.save()
      c.globalAlpha = m.A
      // 光芒
      const kr = m.k(tl, 0.8, E.out3)
      if (kr > 0) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        c.globalAlpha = m.A * kr * 0.5
        c.beginPath()
        const nr = 14
        const rr2 = Cw * (0.6 + kr * 0.75)
        for (let i = 0; i < nr; i++) {
          const a = (i / nr) * TAU + m.t * 0.2
          c.moveTo(cx, cy - Cw * 0.35)
          c.arc(cx, cy - Cw * 0.35, rr2, a, a + (TAU / nr) * 0.42)
          c.closePath()
        }
        c.fillStyle = radial(c, cx, cy - Cw * 0.35, Cw * 0.1, rr2, [rgba(GOLD, 0.7), rgba(GOLD, 0)])
        c.fill()
        c.restore()
      }
      // 皇冠
      c.save()
      c.translate(cx, cy - (1 - kD) * h * 0.55)
      c.rotate(rot)
      c.scale(1 / sq, sq)
      const pts: Array<[number, number]> = [
        [-0.47, 0],
        [-0.5, -0.17],
        [-0.58, -0.62],
        [-0.37, -0.36],
        [-0.27, -0.74],
        [-0.12, -0.4],
        [0, -0.88],
        [0.12, -0.4],
        [0.27, -0.74],
        [0.37, -0.36],
        [0.58, -0.62],
        [0.5, -0.17],
        [0.47, 0]
      ]
      shadow(c, 'rgba(40,20,0,0.45)', Cw * 0.06, Cw * 0.025)
      c.beginPath()
      pts.forEach(([px, py], i) => (i ? c.lineTo(px * Cw, py * Cw) : c.moveTo(px * Cw, py * Cw)))
      c.closePath()
      c.fillStyle = lin(c, -Cw * 0.55, 0, Cw * 0.55, 0, ['#9A6B17', '#F5C451', '#FFF0B0', '#F5C451', '#A8741A'])
      c.fill()
      noShadow(c)
      c.lineJoin = 'round'
      c.strokeStyle = 'rgba(120,80,10,0.8)'
      c.lineWidth = Math.max(1, Cw * 0.008)
      c.stroke()
      // 顶部高光（尖顶内侧一道亮）
      c.fillStyle = lin(c, 0, -Cw * 0.88, 0, -Cw * 0.17, ['rgba(255,255,255,0.35)', 'rgba(255,255,255,0)'])
      c.fill()
      // 冠带
      fillRR(c, -Cw * 0.5, -Cw * 0.2, Cw, Cw * 0.2, Cw * 0.03, lin(c, 0, -Cw * 0.2, 0, 0, ['#FFE68A', '#D9A23A', '#8C5E14']))
      // 珍珠
      c.beginPath()
      for (let i = 0; i < 15; i++) {
        const px = lerp(-Cw * 0.44, Cw * 0.44, i / 14)
        c.moveTo(px + Cw * 0.016, -Cw * 0.025)
        c.arc(px, -Cw * 0.025, Cw * 0.016, 0, TAU)
      }
      for (const i of [2, 4, 6, 8, 10]) {
        const [px, py] = pts[i]
        c.moveTo(px * Cw + Cw * 0.04, py * Cw)
        c.arc(px * Cw, py * Cw, Cw * 0.04, 0, TAU)
      }
      c.fillStyle = radial(c, -Cw * 0.1, -Cw * 0.5, Cw * 0.02, Cw * 0.8, ['#FFFFFF', '#F3EBDD', '#C9BBA2'])
      c.fill()
      // 宝石
      const gems: Array<[number, string, number]> = [
        [0, acc, 0.075],
        [-0.27, '#2E7BFF', 0.05],
        [0.27, '#2E7BFF', 0.05]
      ]
      for (const [gx, gc, gr] of gems) {
        c.beginPath()
        c.ellipse(gx * Cw, -Cw * 0.11, gr * Cw, gr * Cw * 0.78, 0, 0, TAU)
        c.fillStyle = radial(c, gx * Cw - gr * Cw * 0.3, -Cw * 0.11 - gr * Cw * 0.3, gr * Cw * 0.1, gr * Cw * 1.1, [shade(gc, 0.55), gc, shade(gc, -0.45)])
        c.fill()
        c.strokeStyle = '#FFE68A'
        c.lineWidth = Math.max(1, Cw * 0.01)
        c.stroke()
        dot(c, gx * Cw - gr * Cw * 0.3, -Cw * 0.11 - gr * Cw * 0.28, gr * Cw * 0.22, 'rgba(255,255,255,0.8)')
      }
      // 星光
      if (dl > 0) {
        const spots: Array<[number, number]> = [
          [0, -0.88],
          [-0.27, -0.74],
          [0.58, -0.62],
          [0, -0.11],
          [-0.58, -0.62]
        ]
        spots.forEach(([sx, sy], i) => {
          const k = Math.max(0, Math.sin(m.t * 2.2 + i * 2.4)) ** 3
          twinkle(c, sx * Cw, sy * Cw, Cw * 0.09 * k, '#FFFFFF')
        })
      }
      c.restore()
      // 拱形缎带 + 沿弧文字
      const kb = m.k(tl + 0.25, 0.6, E.out3)
      const label = m.s('text')
      if (kb > 0 && label) {
        const fs = m.P ? u * 8 : u * 6.4
        const chs = Array.from(label)
        const ws = chs.map((ch) => measure(c, ch, { size: fs, weight: 900, fam: 'kai' }) + fs * 0.12)
        const tw = ws.reduce((a, b) => a + b, 0)
        const Ra = Cw * 1.5
        const ry = cy + fs * 1.45
        const ocy = ry + Ra
        const span = ((tw + fs * 1.6) / Ra / 2) * kb
        const bwid = fs * 1.6
        // 两端折尾
        for (const sd of [-1, 1]) {
          const a = -Math.PI / 2 + sd * span
          const ex = cx + Math.cos(a) * Ra
          const ey = ocy + Math.sin(a) * Ra
          c.save()
          c.translate(ex, ey)
          c.rotate(a + Math.PI / 2)
          c.beginPath()
          c.moveTo(0, -bwid * 0.4)
          c.lineTo(sd * bwid * 1.1, -bwid * 0.4 + bwid * 0.25)
          c.lineTo(sd * bwid * 0.75, bwid * 0.1 + bwid * 0.25)
          c.lineTo(sd * bwid * 1.1, bwid * 0.55 + bwid * 0.25)
          c.lineTo(0, bwid * 0.55)
          c.closePath()
          c.fillStyle = shade(acc, -0.4)
          c.fill()
          c.restore()
        }
        c.beginPath()
        c.arc(cx, ocy, Ra, -Math.PI / 2 - span, -Math.PI / 2 + span)
        c.strokeStyle = shade(acc, -0.1)
        c.lineWidth = bwid
        c.lineCap = 'butt'
        c.stroke()
        c.beginPath()
        c.arc(cx, ocy, Ra - bwid * 0.36, -Math.PI / 2 - span, -Math.PI / 2 + span)
        c.moveTo(cx + Math.cos(-Math.PI / 2 - span) * (Ra + bwid * 0.36), ocy + Math.sin(-Math.PI / 2 - span) * (Ra + bwid * 0.36))
        c.arc(cx, ocy, Ra + bwid * 0.36, -Math.PI / 2 - span, -Math.PI / 2 + span)
        c.strokeStyle = rgba(GOLD, 0.85)
        c.lineWidth = Math.max(1, fs * 0.05)
        c.stroke()
        let acc0 = -tw / 2
        chs.forEach((ch, i) => {
          const mid = acc0 + ws[i] / 2
          acc0 += ws[i]
          const a = -Math.PI / 2 + mid / Ra
          if (Math.abs(a + Math.PI / 2) > span) return
          c.save()
          c.translate(cx + Math.cos(a) * Ra, ocy + Math.sin(a) * Ra)
          c.rotate(a + Math.PI / 2)
          text(c, ch, 0, fs * 0.04, { size: fs, weight: 900, fam: 'kai', color: '#FFF4D6', stroke: shade(acc, -0.55), sw: fs * 0.1 })
          c.restore()
        })
        const sub = m.s('sub')
        if (sub) text(c, sub, cx, ry + bwid * 0.5 + fs * 0.75, { size: fs * 0.42, weight: 800, fam: 'en', color: '#FFFFFF', ls: fs * 0.12, a: m.k(tl + 0.6, 0.5), shadow: HALO, blur: u * 2 })
      }
      c.restore()
    }
  })
]

/** 公历日期加减天数（不依赖 Date，避免时区差异） */
function addDays(y: number, mo: number, d: number, n: number): [number, number, number] {
  const dim = (yy: number, mm: number): number => [31, (yy % 4 === 0 && yy % 100 !== 0) || yy % 400 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mm - 1]
  let yy = y
  let mm = mo
  let dd = Math.min(d, dim(y, mo)) + n
  while (dd < 1) {
    mm--
    if (mm < 1) {
      mm = 12
      yy--
    }
    dd += dim(yy, mm)
  }
  while (dd > dim(yy, mm)) {
    dd -= dim(yy, mm)
    mm++
    if (mm > 12) {
      mm = 1
      yy++
    }
  }
  return [yy, mm, dd]
}

/** 星期几（0=周日），蔡勒公式 */
function weekday(y: number, mo: number, d: number): number {
  let yy = y
  let mm = mo
  if (mm < 3) {
    mm += 12
    yy--
  }
  const K = yy % 100
  const J = Math.floor(yy / 100)
  const hh = (d + Math.floor((13 * (mm + 1)) / 5) + K + Math.floor(K / 4) + Math.floor(J / 4) + 5 * J) % 7
  return (hh + 6) % 7
}

const MONTH_EN = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER']
const MONTH_CN = ['一月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月']
const WEEK_CN = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']
const WEEK_EN = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY']

/** 星座连线（0..1 归一坐标 + 连线），形状按真实星图简化 */
const ZODIAC: Record<string, { cn: string; en: string; range: string; pts: Array<[number, number]>; e: Array<[number, number]> }> = {
  aries: { cn: '白羊座', en: 'ARIES', range: '3.21 – 4.19', pts: [[0.12, 0.62], [0.42, 0.42], [0.68, 0.4], [0.86, 0.52]], e: [[0, 1], [1, 2], [2, 3]] },
  taurus: { cn: '金牛座', en: 'TAURUS', range: '4.20 – 5.20', pts: [[0.08, 0.2], [0.38, 0.44], [0.52, 0.52], [0.6, 0.64], [0.46, 0.68], [0.92, 0.3], [0.3, 0.84]], e: [[0, 1], [1, 2], [2, 3], [3, 5], [2, 4], [4, 6]] },
  gemini: { cn: '双子座', en: 'GEMINI', range: '5.21 – 6.21', pts: [[0.22, 0.15], [0.26, 0.4], [0.28, 0.65], [0.2, 0.88], [0.58, 0.12], [0.62, 0.38], [0.68, 0.62], [0.78, 0.86], [0.4, 0.3]], e: [[0, 1], [1, 2], [2, 3], [4, 5], [5, 6], [6, 7], [1, 8], [8, 5]] },
  cancer: { cn: '巨蟹座', en: 'CANCER', range: '6.22 – 7.22', pts: [[0.5, 0.45], [0.52, 0.12], [0.2, 0.84], [0.8, 0.8], [0.48, 0.6]], e: [[1, 0], [0, 4], [4, 2], [4, 3]] },
  leo: { cn: '狮子座', en: 'LEO', range: '7.23 – 8.22', pts: [[0.14, 0.26], [0.2, 0.12], [0.34, 0.1], [0.4, 0.24], [0.36, 0.42], [0.38, 0.6], [0.7, 0.5], [0.9, 0.66], [0.72, 0.72]], e: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 8], [8, 7], [7, 6], [6, 4]] },
  virgo: { cn: '处女座', en: 'VIRGO', range: '8.23 – 9.22', pts: [[0.08, 0.3], [0.26, 0.36], [0.42, 0.46], [0.56, 0.36], [0.7, 0.2], [0.6, 0.6], [0.78, 0.72], [0.92, 0.62], [0.44, 0.78]], e: [[0, 1], [1, 2], [2, 3], [3, 4], [2, 5], [5, 6], [6, 7], [5, 8]] },
  libra: { cn: '天秤座', en: 'LIBRA', range: '9.23 – 10.23', pts: [[0.5, 0.14], [0.24, 0.4], [0.78, 0.38], [0.3, 0.76], [0.72, 0.8]], e: [[0, 1], [0, 2], [1, 2], [1, 3], [2, 4]] },
  scorpio: { cn: '天蝎座', en: 'SCORPIO', range: '10.24 – 11.22', pts: [[0.08, 0.18], [0.14, 0.34], [0.24, 0.26], [0.34, 0.4], [0.44, 0.52], [0.5, 0.68], [0.58, 0.8], [0.72, 0.86], [0.85, 0.78], [0.9, 0.64]], e: [[0, 1], [2, 1], [1, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9]] },
  sagittarius: { cn: '射手座', en: 'SAGITTARIUS', range: '11.23 – 12.21', pts: [[0.3, 0.4], [0.5, 0.32], [0.62, 0.46], [0.55, 0.64], [0.32, 0.66], [0.16, 0.5], [0.78, 0.3], [0.86, 0.56], [0.46, 0.16]], e: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0], [0, 5], [4, 5], [2, 6], [2, 7], [3, 7], [1, 8]] },
  capricorn: { cn: '摩羯座', en: 'CAPRICORN', range: '12.22 – 1.19', pts: [[0.1, 0.26], [0.3, 0.36], [0.5, 0.62], [0.62, 0.72], [0.86, 0.4], [0.88, 0.22], [0.72, 0.5]], e: [[0, 1], [1, 2], [2, 3], [3, 6], [6, 4], [4, 5], [5, 0]] },
  aquarius: { cn: '水瓶座', en: 'AQUARIUS', range: '1.20 – 2.18', pts: [[0.08, 0.3], [0.26, 0.22], [0.44, 0.36], [0.56, 0.24], [0.7, 0.46], [0.6, 0.66], [0.8, 0.82], [0.92, 0.6]], e: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7]] },
  pisces: { cn: '双鱼座', en: 'PISCES', range: '2.19 – 3.20', pts: [[0.1, 0.2], [0.2, 0.1], [0.27, 0.24], [0.16, 0.3], [0.36, 0.5], [0.55, 0.86], [0.7, 0.66], [0.84, 0.56], [0.93, 0.63], [0.86, 0.72]], e: [[0, 1], [1, 2], [2, 3], [3, 0], [2, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 7]] }
}

/** 数字蜡烛表面的两块平铺图案（斜条纹 / 闪粉），按字号档位缓存，只在字号变化较大时重建 */
let candleTiles: { size: number; stripe: CanvasPattern; glitter: CanvasPattern } | null = null

function candlePatterns(c: C, fs: number): { stripe: CanvasPattern; glitter: CanvasPattern } | null {
  const T = Math.max(12, Math.round(fs * 0.16))
  if (candleTiles && Math.abs(candleTiles.size - T) <= 1) return candleTiles
  if (typeof document === 'undefined') return null
  // 斜条纹：x + y = k·T 三条线拼成无缝 45° 条纹
  const a = document.createElement('canvas')
  a.width = T
  a.height = T
  const ga = a.getContext('2d')
  // 闪粉：2T 见方里撒几颗亮点
  const b = document.createElement('canvas')
  b.width = T * 2
  b.height = T * 2
  const gb = b.getContext('2d')
  if (!ga || !gb) return null
  ga.strokeStyle = 'rgba(255,255,255,0.4)'
  ga.lineWidth = T * 0.32
  ga.beginPath()
  for (let k = 0; k <= 2; k++) {
    ga.moveTo(k * T + 1, -1)
    ga.lineTo(k * T - T - 1, T + 1)
  }
  ga.stroke()
  gb.fillStyle = 'rgba(255,255,255,0.85)'
  gb.beginPath()
  for (let i = 0; i < 7; i++) {
    const px = hash(i, 141) * T * 2
    const py = hash(i, 142) * T * 2
    const pr = Math.max(0.8, T * (0.03 + hash(i, 143) * 0.05))
    gb.moveTo(px + pr, py)
    gb.arc(px, py, pr, 0, TAU)
  }
  gb.fill()
  const stripe = c.createPattern(a, 'repeat')
  const glitter = c.createPattern(b, 'repeat')
  if (!stripe || !glitter) return null
  candleTiles = { size: T, stripe, glitter }
  return candleTiles
}

const BIRTHDAY_C: MotionAssetDef[] = [
  motion({
    id: 'bd-tear-calendar',
    name: '撕页日历',
    cat: 'birthday',
    sec: 7,
    build: 2.8,
    note: '撕页日历倒数到生日：一本带金属装订环的手撕台历，一页页被撕下来（翻转着往下掉、渐渐消失），日期一天天往前跳到生日那天停住；最后一页上大号日期被红色马克笔手绘圈出来，旁边手写一行备注。每页有月份英文、年份、中文星期，周日数字是红色。生日倒计时、纪念日、「终于等到这一天」类开场用',
    params: [P.num('year', '年', 2026, 1900, 2100, 1), P.num('month', '月', 10, 1, 12, 1), P.num('day', '日', 3, 1, 31, 1), P.num('pages', '撕掉几页', 5, 1, 9, 1), P.text('text', '手写备注', '小满生日'), P.accent('#E5383B')],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', '#E5383B')
      const kIn = m.k(0, 0.5, E.outBack)
      if (kIn <= 0) return
      const Y = Math.round(clamp(m.n('year', 2026), 1900, 2100))
      const MO = Math.round(clamp(m.n('month', 10), 1, 12))
      const D = Math.round(clamp(m.n('day', 3), 1, 31))
      const N = Math.round(clamp(m.n('pages', 5), 1, 9))
      const H = m.P ? w * 0.68 : h * 0.56
      const W = H * 0.86
      const cx = w / 2
      const cy = m.P ? h * 0.4 : h * 0.47
      const x0 = cx - W / 2
      const y0 = cy - H / 2
      const bar = H * 0.1
      const gap = 0.36
      const t0 = 0.6
      const done = clamp(Math.floor((m.T - t0) / gap + 1e-6), 0, N)
      const page = (n: number): void => {
        const [yy, mm, dd] = addDays(Y, MO, D, n - N)
        const wd = weekday(yy, mm, dd)
        const py = y0 + bar
        const ph = H - bar
        fillRR(c, x0, py, W, ph, [0, 0, H * 0.03, H * 0.03], '#FFFDF8')
        // 页头
        c.fillStyle = '#F3EDE2'
        c.fillRect(x0, py, W, ph * 0.2)
        text(c, MONTH_EN[mm - 1], x0 + W * 0.08, py + ph * 0.1, { size: ph * 0.075, weight: 800, fam: 'en', color: '#2B2E38', align: 'left', ls: ph * 0.008 })
        text(c, `${yy} · ${MONTH_CN[mm - 1]}`, x0 + W * 0.92, py + ph * 0.1, { size: ph * 0.06, weight: 700, fam: 'sans', color: '#7A7468', align: 'right' })
        // 撕页孔线
        line(c, x0 + W * 0.05, py + ph * 0.2, x0 + W * 0.95, py + ph * 0.2, 'rgba(120,110,95,0.45)', Math.max(1, H * 0.004), [H * 0.012, H * 0.012])
        const red = wd === 0 || n === N
        text(c, String(dd), cx, py + ph * 0.53, { size: ph * 0.46, weight: 900, fam: 'num', color: red ? acc : '#22252E' })
        text(c, WEEK_CN[wd], cx, py + ph * 0.8, { size: ph * 0.075, weight: 800, fam: 'sans', color: red ? acc : '#3A3D46' })
        text(c, WEEK_EN[wd], cx, py + ph * 0.89, { size: ph * 0.045, weight: 700, fam: 'en', color: '#9A9488', ls: ph * 0.01 })
      }
      c.save()
      c.globalAlpha = m.A * clamp(kIn)
      c.translate(cx, cy)
      c.scale(kIn, kIn)
      c.translate(-cx, -cy)
      // 页堆厚度（越撕越薄）
      const thick = N - done + 2
      for (let i = Math.min(thick, 6); i > 0; i--) {
        fillRR(c, x0 + i * H * 0.004, y0 + bar + i * H * 0.006, W, H - bar, [0, 0, H * 0.03, H * 0.03], i % 2 ? '#E9E2D4' : '#F6F1E7')
      }
      shadow(c, 'rgba(0,0,0,0.35)', H * 0.06, H * 0.02)
      fillRR(c, x0, y0 + bar, W, H - bar, [0, 0, H * 0.03, H * 0.03], '#FFFDF8')
      noShadow(c)
      page(done)
      // 正在撕的那页
      const ti = Math.floor((m.T - t0) / gap)
      if (ti >= 0 && ti < N) {
        const q = clamp((m.T - t0 - ti * gap) / 0.7)
        if (q < 1) {
          c.save()
          c.globalAlpha *= 1 - q * q
          c.translate(x0 + W, y0 + bar)
          c.rotate(E.in2(q) * 0.9)
          c.translate(q * W * 0.25, q * q * H * 1.1)
          c.translate(-(x0 + W), -(y0 + bar))
          page(ti)
          c.restore()
        }
      }
      // 装订条 + 环
      fillRR(c, x0 - W * 0.02, y0, W * 1.04, bar, [H * 0.03, H * 0.03, 0, 0], lin(c, 0, y0, 0, y0 + bar, [shade(acc, 0.1), shade(acc, -0.35)]))
      for (let i = 0; i < 2; i++) {
        const rx = x0 + W * (0.28 + i * 0.44)
        c.beginPath()
        c.ellipse(rx, y0 + bar * 0.15, bar * 0.22, bar * 0.62, 0, Math.PI * 0.95, Math.PI * 2.05)
        c.strokeStyle = '#C9CDD6'
        c.lineWidth = Math.max(1.5, bar * 0.14)
        c.stroke()
        dot(c, rx, y0 + bar * 0.62, bar * 0.14, 'rgba(0,0,0,0.5)')
      }
      // 手绘红圈 + 手写备注
      const tEnd = t0 + N * gap + 0.5
      const kc = m.k(tEnd, 0.7, E.io2)
      if (kc > 0) {
        const ph = H - bar
        scribbleRing(c, cx, y0 + bar + ph * 0.51, W * 0.3, ph * 0.23, kc, acc, Math.max(2, H * 0.016), 3)
      }
      c.restore()
      const note = m.s('text')
      const kn = m.k(tEnd + 0.55, 0.7, E.out2)
      if (note && kn > 0) {
        const fs = m.P ? u * 8 : u * 6.5
        const nx = m.P ? cx : x0 + W + u * 3
        const ny = m.P ? y0 + H + u * 9 : cy + H * 0.05
        const nw = measure(c, note, { size: fs, weight: 700, fam: 'hand' })
        c.save()
        c.translate(nx, ny)
        c.rotate(-0.06)
        c.beginPath()
        c.rect(m.P ? -nw / 2 - u : -u, -fs, (nw + u * 2) * kn, fs * 2)
        c.clip()
        text(c, note, 0, 0, { size: fs, weight: 700, fam: 'hand', color: '#FFFFFF', align: m.P ? 'center' : 'left', stroke: shade(acc, -0.1), sw: fs * 0.16, shadow: HALO, blur: u * 1.5 })
        c.restore()
      }
    }
  }),

  motion({
    id: 'bd-zodiac-card',
    name: '星座生日卡',
    cat: 'birthday',
    sec: 8,
    build: 2.6,
    note: '星座生日卡：一张深蓝塔罗风长卡片翻转出现（金色双线边框 + 四角花饰），上半部分是圆形星图，背景细碎星点闪烁，所选星座的主星一颗颗亮起、金色连线一笔笔把星座连出来；下面衬线金字星座名、英文、日期区间，再弹出三个性格标签。卡面不时扫过一道柔光。按出生月份选星座，生日祝福、星座博主、性格测试类视频用',
    params: [
      P.pick('sign', '星座', 'libra', Object.entries(ZODIAC).map(([k, v]) => [k, v.cn] as [string, string])),
      P.text('text', '性格标签（分号分隔）', '优雅；浪漫；追求平衡'),
      P.accent('#F5C451')
    ],
    draw(m) {
      const { c, w, h } = m
      const acc = m.col('accent', GOLD)
      const zd = ZODIAC[m.s('sign', 'libra')] ?? ZODIAC.libra
      const kF = m.k(0, 0.8, E.out3)
      if (kF <= 0) return
      const CH = m.P ? Math.min(h * 0.6, w * 1.2) : h * 0.8
      const CW = CH / 1.55
      const cx = w / 2
      const cy = m.P ? h * 0.44 : h * 0.5
      const x0 = cx - CW / 2
      const y0 = cy - CH / 2
      const flip = Math.cos((1 - kF) * Math.PI * 0.5)
      c.save()
      c.globalAlpha = m.A * clamp(kF * 2)
      c.translate(cx, cy)
      c.scale(Math.max(0.02, flip), 1)
      c.translate(-cx, -cy)
      shadow(c, 'rgba(0,0,0,0.5)', CW * 0.08, CW * 0.03)
      fillRR(c, x0, y0, CW, CH, CW * 0.05, lin(c, 0, y0, 0, y0 + CH, ['#1C2452', '#121838', '#0B0F26']))
      noShadow(c)
      strokeRR(c, x0 + CW * 0.035, y0 + CW * 0.035, CW * 0.93, CH - CW * 0.07, CW * 0.03, rgba(acc, 0.9), Math.max(1, CW * 0.006))
      strokeRR(c, x0 + CW * 0.055, y0 + CW * 0.055, CW * 0.89, CH - CW * 0.11, CW * 0.02, rgba(acc, 0.45), Math.max(1, CW * 0.003))
      // 四角花饰
      for (const [sx, sy] of [
        [1, 1],
        [-1, 1],
        [1, -1],
        [-1, -1]
      ]) {
        const ox = sx > 0 ? x0 + CW * 0.055 : x0 + CW * 0.945
        const oy = sy > 0 ? y0 + CW * 0.055 : y0 + CH - CW * 0.055
        c.beginPath()
        c.arc(ox, oy, CW * 0.06, sx > 0 ? (sy > 0 ? 0 : -Math.PI / 2) : sy > 0 ? Math.PI / 2 : Math.PI, (sx > 0 ? (sy > 0 ? 0 : -Math.PI / 2) : sy > 0 ? Math.PI / 2 : Math.PI) + Math.PI / 2)
        c.strokeStyle = rgba(acc, 0.8)
        c.lineWidth = Math.max(1, CW * 0.006)
        c.stroke()
        star(c, ox + sx * CW * 0.03, oy + sy * CW * 0.03, CW * 0.018, CW * 0.007, 4)
        c.fillStyle = acc
        c.fill()
      }
      // 星图
      const R = CW * 0.38
      const scx = cx
      const scy = y0 + CW * 0.1 + R
      dot(c, scx, scy, R, radial(c, scx, scy, R * 0.1, R, ['rgba(70,90,180,0.35)', 'rgba(20,28,70,0.2)']))
      c.beginPath()
      c.arc(scx, scy, R, 0, TAU)
      c.strokeStyle = rgba(acc, 0.55)
      c.lineWidth = Math.max(1, CW * 0.004)
      c.stroke()
      c.beginPath()
      for (let i = 0; i < 72; i++) {
        const a = (i / 72) * TAU
        const r1 = R * (i % 6 ? 0.97 : 0.93)
        c.moveTo(scx + Math.cos(a) * R, scy + Math.sin(a) * R)
        c.lineTo(scx + Math.cos(a) * r1, scy + Math.sin(a) * r1)
      }
      c.stroke()
      // 背景星点（合批）
      c.beginPath()
      for (let i = 0; i < 70; i++) {
        const a = hash(i, 81) * TAU
        const r = Math.sqrt(hash(i, 82)) * R * 0.9
        const tw = 0.5 + 0.5 * Math.sin(m.t * (1 + hash(i, 83) * 2) + i)
        const pr = CW * (0.002 + hash(i, 84) * 0.004) * (0.5 + tw * 0.5)
        const px = scx + Math.cos(a) * r
        const py = scy + Math.sin(a) * r
        c.moveTo(px + pr, py)
        c.arc(px, py, pr, 0, TAU)
      }
      c.fillStyle = 'rgba(220,230,255,0.7)'
      c.fill()
      // 星座：主星逐颗亮 + 连线逐笔画
      const box = R * 1.3
      const P2 = ([px, py]: [number, number]): [number, number] => [scx - box / 2 + px * box, scy - box / 2 + py * box]
      const tS = 0.8
      const kE = clamp((m.T - tS - 0.3) / 1.4)
      const ne = zd.e.length
      c.lineCap = 'round'
      zd.e.forEach(([a, b], i) => {
        const q = clamp(kE * ne - i)
        if (q <= 0) return
        const [ax, ay] = P2(zd.pts[a])
        const [bx, by] = P2(zd.pts[b])
        line(c, ax, ay, lerp(ax, bx, q), lerp(ay, by, q), rgba(acc, 0.75), Math.max(1, CW * 0.006))
      })
      zd.pts.forEach((p, i) => {
        const k = E.outBack(clamp((m.T - tS - i * 0.1) / 0.35))
        if (k <= 0) return
        const [px, py] = P2(p)
        const tw = 0.8 + 0.2 * Math.sin(m.t * 3 + i)
        c.save()
        c.globalCompositeOperation = 'lighter'
        glow(c, px, py, CW * 0.06 * k, '#BFD4FF', 0.5 * tw)
        c.restore()
        twinkle(c, px, py, CW * 0.032 * k * tw, '#FFFFFF')
        dot(c, px, py, CW * 0.009 * k, '#FFFFFF')
      })
      // 文字
      const kt = m.k(1.6, 0.6, E.out3)
      if (kt > 0) {
        const ty = scy + R + CW * 0.17
        const ns = CW * 0.14
        text(c, zd.cn, cx, ty, { size: ns, weight: 800, fam: 'serif', color: lin(c, 0, ty - ns / 2, 0, ty + ns / 2, ['#FFF6D8', acc]), a: kt, ls: ns * 0.12 })
        text(c, zd.en, cx, ty + ns * 0.85, { size: ns * 0.32, weight: 700, fam: 'en', color: rgba(acc, 0.85), a: kt, ls: ns * 0.12 })
        line(c, cx - CW * 0.22 * kt, ty + ns * 1.2, cx + CW * 0.22 * kt, ty + ns * 1.2, rgba(acc, 0.5), 1)
        text(c, zd.range, cx, ty + ns * 1.55, { size: ns * 0.3, weight: 600, fam: 'serif', color: 'rgba(230,235,255,0.75)', a: kt, ls: ns * 0.04 })
        const tags = items(m.s('text'), 3)
        const tfs = ns * 0.34
        const tws = tags.map((s) => measure(c, s, { size: tfs, weight: 700, fam: 'sans' }) + tfs * 1.6)
        const total = tws.reduce((a, b) => a + b, 0) + (tags.length - 1) * tfs * 0.6
        let tx = cx - total / 2
        tags.forEach((s, i) => {
          const kk = E.outBack(clamp((m.T - 2 - i * 0.12) / 0.4))
          if (kk > 0) {
            const yy = ty + ns * 2.25
            c.save()
            c.translate(tx + tws[i] / 2, yy)
            c.scale(kk, kk)
            fillRR(c, -tws[i] / 2, -tfs * 0.9, tws[i], tfs * 1.8, tfs * 0.9, rgba(acc, 0.14))
            strokeRR(c, -tws[i] / 2, -tfs * 0.9, tws[i], tfs * 1.8, tfs * 0.9, rgba(acc, 0.7), 1)
            text(c, s, 0, tfs * 0.04, { size: tfs, weight: 700, fam: 'sans', color: '#FFF1C8' })
            c.restore()
          }
          tx += tws[i] + tfs * 0.6
        })
      }
      // 扫光
      const q = fract((m.t - 1) / 4.5)
      if (m.T > 1 && q < 0.3) sheen(c, x0, y0, CW, CH, q / 0.3, CW * 0.05, 'rgba(200,215,255,0.16)', 0.3)
      c.restore()
    }
  }),

  motion({
    id: 'bd-longevity-noodles',
    name: '长寿面',
    cat: 'birthday',
    sec: 8,
    build: 2,
    note: '长寿面：一只青花瓷大碗（碗身一圈蓝色卷草纹、正面红色「寿」字）弹出来，碗里清汤、一窝面条、荷包蛋和葱花，三缕热气不断往上飘；一双筷子从右上方伸进来夹起一根长长的面条往上提，面条一路晃着拉长、提到高处后轻轻上下颠；旁边（竖屏在下方）楷体「长寿面」和祝福小字。过生日吃长寿面、家人做饭、长辈寿宴、美食 vlog 用',
    params: [P.text('text', '大字', '长寿面'), P.text('sub', '小字', '福寿绵长 · 岁岁安康'), P.accent('#C8102E')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#C8102E')
      const BLUE = '#1F4FA8'
      const rw = m.P ? w * 0.32 : h * 0.25
      const cx = m.P ? w / 2 : w * 0.38
      const by = m.P ? h * 0.48 : h * 0.6
      const kB = m.k(0, 0.6, E.outBack)
      if (kB <= 0) return
      c.save()
      c.globalAlpha = m.A
      c.translate(cx, by)
      c.scale(kB, kB)
      const er = rw * 0.28
      // 碗内（汤 + 面 + 蛋 + 葱花）
      c.save()
      c.beginPath()
      c.ellipse(0, 0, rw * 0.94, er * 0.88, 0, 0, TAU)
      c.clip()
      c.fillStyle = lin(c, 0, -er, 0, er, ['#E9C27A', '#C98D3E'])
      c.fillRect(-rw, -er, rw * 2, er * 2)
      c.beginPath()
      for (let i = 0; i < 22; i++) {
        const yy = -er * 0.55 + (i / 21) * er * 1.2
        const amp = er * 0.12
        for (let s = 0; s <= 16; s++) {
          const xx = -rw * 0.8 + (s / 16) * rw * 1.6
          const py = yy + Math.sin(s * 0.9 + i * 1.7) * amp
          if (s) c.lineTo(xx, py)
          else c.moveTo(xx, py)
        }
      }
      c.strokeStyle = '#FFF0C8'
      c.lineWidth = Math.max(1.2, rw * 0.022)
      c.stroke()
      c.strokeStyle = 'rgba(180,130,60,0.35)'
      c.lineWidth = Math.max(1, rw * 0.006)
      c.stroke()
      // 荷包蛋
      c.beginPath()
      c.ellipse(-rw * 0.3, -er * 0.15, rw * 0.22, er * 0.5, -0.1, 0, TAU)
      c.fillStyle = '#FFFDF5'
      c.fill()
      dot(c, -rw * 0.28, -er * 0.18, rw * 0.085, radial(c, -rw * 0.3, -er * 0.25, rw * 0.01, rw * 0.09, ['#FFE08A', '#FFB020', '#E58A00']))
      // 葱花（合批）
      c.beginPath()
      for (let i = 0; i < 18; i++) {
        const px = (hash(i, 91) - 0.5) * rw * 1.5
        const py = (hash(i, 92) - 0.5) * er * 1.2
        const pr = rw * (0.018 + hash(i, 93) * 0.014)
        c.moveTo(px + pr, py)
        c.arc(px, py, pr, 0, TAU)
      }
      c.fillStyle = '#3FAE4A'
      c.fill()
      c.restore()
      // 碗身
      c.beginPath()
      c.moveTo(-rw, 0)
      c.bezierCurveTo(-rw, rw * 0.5, -rw * 0.55, rw * 0.72, -rw * 0.36, rw * 0.74)
      c.lineTo(rw * 0.36, rw * 0.74)
      c.bezierCurveTo(rw * 0.55, rw * 0.72, rw, rw * 0.5, rw, 0)
      c.ellipse(0, 0, rw, er, 0, 0, Math.PI)
      c.closePath()
      shadow(c, 'rgba(0,0,0,0.35)', rw * 0.1, rw * 0.04)
      c.fillStyle = lin(c, -rw, 0, rw, 0, ['#D9DEE8', '#FFFFFF', '#F2F4F8', '#B9C0CE'])
      c.fill()
      noShadow(c)
      c.save()
      c.clip()
      // 青花：口沿下两道线 + 卷草纹 + 近足一道线
      c.strokeStyle = BLUE
      c.lineWidth = Math.max(1, rw * 0.012)
      c.beginPath()
      c.ellipse(0, rw * 0.06, rw, er, 0, 0.05, Math.PI - 0.05)
      c.stroke()
      c.beginPath()
      c.ellipse(0, rw * 0.6, rw * 0.5, er * 0.25, 0, 0, Math.PI)
      c.stroke()
      c.beginPath()
      for (let i = 0; i < 9; i++) {
        const px = -rw * 0.85 + i * rw * 0.21
        const py = er + rw * 0.05 + Math.sin(i * 1.2) * rw * 0.015
        for (let s = 0; s <= 14; s++) {
          const a = (s / 14) * TAU * 0.9
          const r = rw * 0.055 * (1 - s / 20)
          const qx = px + Math.cos(a + i) * r
          const qy = py + Math.sin(a + i) * r * 0.8
          if (s) c.lineTo(qx, qy)
          else c.moveTo(qx, qy)
        }
      }
      c.lineWidth = Math.max(1, rw * 0.014)
      c.stroke()
      c.restore()
      // 圈足
      fillRR(c, -rw * 0.36, rw * 0.73, rw * 0.72, rw * 0.08, rw * 0.02, '#C9CED9')
      // 正面「寿」字
      dot(c, 0, rw * 0.5, rw * 0.13, '#FFFFFF')
      c.beginPath()
      c.arc(0, rw * 0.5, rw * 0.13, 0, TAU)
      c.strokeStyle = BLUE
      c.lineWidth = Math.max(1, rw * 0.01)
      c.stroke()
      text(c, '寿', 0, rw * 0.505, { size: rw * 0.19, weight: 900, fam: 'kai', color: acc })
      // 口沿
      c.beginPath()
      c.ellipse(0, 0, rw, er, 0, 0, TAU)
      c.strokeStyle = '#FFFFFF'
      c.lineWidth = Math.max(1.5, rw * 0.03)
      c.stroke()
      c.strokeStyle = BLUE
      c.lineWidth = Math.max(1, rw * 0.008)
      c.beginPath()
      c.ellipse(0, 0, rw * 0.985, er * 0.95, 0, 0, TAU)
      c.stroke()
      // 筷子夹面
      const kL = m.k(0.8, 1.3, E.io2)
      if (kL > 0) {
        const bob = Math.sin(Math.max(0, m.T - 2.1) * 2.4) * rw * 0.04 * clamp(m.T - 2.1)
        const tipX = rw * 0.12
        const tipY = lerp(-er * 0.2, -rw * 1.15, kL) + bob
        const enter = m.k(0.5, 0.4, E.out3)
        const off = (1 - enter) * rw * 1.2
        // 面条：从汤里到筷尖，一路摆动
        c.beginPath()
        const n = 30
        for (let i = 0; i <= n; i++) {
          const q = i / n
          const yy = lerp(-er * 0.1, tipY, q)
          const sway = Math.sin(q * 9 - m.t * 3) * rw * 0.05 * Math.sin(q * Math.PI) + Math.sin(m.t * 1.3) * rw * 0.03 * q
          const xx = lerp(-rw * 0.05, tipX, q) + sway
          if (i) c.lineTo(xx, yy)
          else c.moveTo(xx, yy)
        }
        c.lineCap = 'round'
        c.strokeStyle = 'rgba(180,130,60,0.6)'
        c.lineWidth = Math.max(2, rw * 0.034)
        c.stroke()
        c.strokeStyle = '#FFF0C8'
        c.lineWidth = Math.max(1.5, rw * 0.024)
        c.stroke()
        // 两根筷子
        for (let j = 0; j < 2; j++) {
          const sx = tipX + off + rw * (j ? 0.02 : -0.03)
          const sy = tipY + (j ? rw * 0.02 : -rw * 0.02) - off * 0.4
          const ex = sx + rw * 1.1
          const ey = sy - rw * (0.75 + j * 0.08)
          c.beginPath()
          c.moveTo(sx, sy)
          c.lineTo(ex, ey)
          c.strokeStyle = '#7A3E1C'
          c.lineWidth = Math.max(2, rw * 0.045)
          c.stroke()
          c.strokeStyle = 'rgba(255,220,180,0.35)'
          c.lineWidth = Math.max(1, rw * 0.012)
          c.stroke()
          line(c, lerp(sx, ex, 0.78), lerp(sy, ey, 0.78), ex, ey, acc, Math.max(2, rw * 0.05))
        }
      }
      // 热气
      for (let i = 0; i < 3; i++) {
        const p = fract(m.t * 0.32 + i / 3)
        smoke(c, (i - 1) * rw * 0.42 - rw * 0.1, -er * 0.3, rw * 0.11, p, i * 2.3)
      }
      c.restore()
      // 文案
      const kt = m.k(1.6, 0.6, E.out3)
      const title = m.s('text')
      if (kt > 0 && title) {
        const tx = m.P ? w / 2 : w * 0.72
        const ty = m.P ? by + rw * 1.25 : h * 0.44
        const maxW = m.P ? z.W : w * 0.4
        const fs0 = m.P ? u * 14 : u * 13
        const fs = Math.min(fs0, (fs0 * maxW) / Math.max(1, measure(c, title, { size: fs0, weight: 900, fam: 'kai', ls: fs0 * 0.1 })))
        text(c, title, tx, ty + (1 - kt) * u * 3, { size: fs, weight: 900, fam: 'kai', ls: fs * 0.1, color: '#FFFFFF', stroke: acc, sw: fs * 0.12, a: kt * m.A, shadow: HALO, blur: u * 2 })
        const sub = m.s('sub')
        if (sub) text(c, sub, tx, ty + fs * 0.95, { size: fs * 0.3, weight: 700, fam: 'kai', color: CREAM, ls: fs * 0.05, a: m.k(1.9, 0.5) * m.A, shadow: HALO, blur: u * 1.5, maxW })
      }
    }
  }),

  motion({
    id: 'bd-pinata',
    name: '打皮纳塔',
    cat: 'birthday',
    sec: 7,
    build: 3.4,
    note: '打皮纳塔：一颗五角星彩条流苏皮纳塔吊在绳上晃，一根木棒从左下挥上来连打三下——每打一下皮纳塔被打得乱晃、出现裂纹，第三下「砰」地炸开，五角碎片飞散、一大把包装糖果和彩屑抛出来往下掉，最后弹出「PARTY TIME!」大字。派对游戏、整蛊开场、惊喜揭晓用',
    params: [P.text('text', '炸开后的大字', 'PARTY TIME!'), P.accent('#FF5C8A')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#FF5C8A')
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const S = m.P ? w * 0.24 : h * 0.2
      const ax = w / 2
      const ay = 0
      const L = m.P ? h * 0.3 : h * 0.36
      const hits = [1.0, 1.7, 2.4]
      const burst = hits[2]
      // 摆动：初始轻摆 + 每次击打后的冲量
      let sw = Math.sin(m.t * 1.6) * 0.05
      hits.forEach((th, i) => {
        const d = m.T - th
        if (d > 0) sw += Math.sin(d * 7) * Math.exp(-d * 2.2) * (0.22 + i * 0.05)
      })
      const px = ax + Math.sin(sw) * L
      const py = ay + Math.cos(sw) * L - (1 - kIn) * h * 0.4
      c.save()
      c.globalAlpha = m.A
      if (m.T < burst) {
        line(c, ax, ay, px, py - S * 0.95, 'rgba(240,235,225,0.85)', Math.max(1, u * 0.3))
        const [shx, shy] = shakeAt(m.T, hits.filter((th) => m.T >= th).pop() ?? -9, S * 0.05, 0.25)
        c.save()
        c.translate(px + shx, py + shy)
        c.rotate(sw * 0.6)
        // 星形 + 彩条流苏（裁在星里横向条纹，每条下沿锯齿）
        star(c, 0, 0, S, S * 0.48)
        c.save()
        c.clip()
        const bands = 9
        for (let i = 0; i < bands; i++) {
          const y0 = -S + (i / bands) * S * 2
          c.beginPath()
          c.moveTo(-S, y0)
          c.lineTo(S, y0)
          const bh2 = (S * 2) / bands
          for (let k = 0; k <= 24; k++) {
            const xx = S - (k / 24) * S * 2
            c.lineTo(xx, y0 + bh2 + (k % 2 ? bh2 * 0.35 : 0))
          }
          c.closePath()
          c.fillStyle = CANDY[i % CANDY.length]
          c.fill()
          c.fillStyle = 'rgba(255,255,255,0.18)'
          c.fillRect(-S, y0, S * 2, bh2 * 0.25)
        }
        c.fillStyle = radial(c, -S * 0.3, -S * 0.3, S * 0.1, S * 1.2, ['rgba(255,255,255,0.18)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.25)'])
        c.fillRect(-S, -S, S * 2, S * 2)
        // 裂纹
        const cracks = hits.filter((th) => m.T >= th).length
        c.strokeStyle = 'rgba(30,10,20,0.75)'
        c.lineWidth = Math.max(1.5, S * 0.025)
        c.lineJoin = 'miter'
        for (let j = 0; j < cracks; j++) {
          c.beginPath()
          let qx = -S * 0.2 + j * S * 0.18
          let qy = -S * 0.1 + j * S * 0.12
          c.moveTo(qx, qy)
          for (let s = 0; s < 5; s++) {
            qx += S * (0.12 + hash(j * 7 + s, 95) * 0.1) * (j % 2 ? -1 : 1)
            qy += S * (hash(j * 7 + s, 96) - 0.45) * 0.3
            c.lineTo(qx, qy)
          }
          c.stroke()
        }
        c.restore()
        star(c, 0, 0, S, S * 0.48)
        c.strokeStyle = 'rgba(255,255,255,0.7)'
        c.lineWidth = Math.max(1, S * 0.02)
        c.stroke()
        // 尖角流苏
        for (let i = 0; i < 5; i++) {
          if (i === 0) continue
          const a = -Math.PI / 2 + (i * TAU) / 5
          const tx = Math.cos(a) * S
          const ty = Math.sin(a) * S
          c.beginPath()
          for (let k = 0; k < 4; k++) {
            const wv = Math.sin(m.t * 4 + i + k) * S * 0.06
            c.moveTo(tx, ty)
            c.quadraticCurveTo(tx + wv, ty + S * 0.25, tx + (k - 1.5) * S * 0.04 + wv, ty + S * 0.42)
          }
          c.strokeStyle = CANDY[(i + 2) % CANDY.length]
          c.lineWidth = Math.max(1.5, S * 0.03)
          c.lineCap = 'round'
          c.stroke()
        }
        c.restore()
      }
      // 木棒
      const pvx = m.P ? z.L - u * 6 : w * 0.18
      const pvy = m.P ? h * 0.62 : h * 0.98
      const SL = Math.hypot(px - pvx, py - pvy) - S * 0.35
      const aT = Math.atan2(py - pvy, px - pvx)
      let a = aT + 0.75
      for (const th of hits) {
        const d = m.T - th
        if (d > -0.35 && d <= 0) a = lerp(aT + 1, aT, E.in3((d + 0.35) / 0.35))
        else if (d > 0 && d < 0.3) a = lerp(aT, aT + 0.75, E.out2(d / 0.3))
      }
      const kStick = m.k(0.4, 0.4, E.out3) * (1 - m.k(burst + 0.4, 0.5))
      if (kStick > 0) {
        c.save()
        c.globalAlpha = m.A * kStick
        c.translate(pvx, pvy)
        c.rotate(a)
        c.beginPath()
        c.moveTo(0, -S * 0.05)
        c.lineTo(SL, -S * 0.08)
        c.lineTo(SL, S * 0.08)
        c.lineTo(0, S * 0.05)
        c.closePath()
        c.fillStyle = lin(c, 0, -S * 0.08, 0, S * 0.08, ['#E2B27A', '#B07A44', '#7A4E26'])
        c.fill()
        for (let k = 0; k < 4; k++) line(c, SL * (0.2 + k * 0.05), -S * 0.06, SL * (0.2 + k * 0.05), S * 0.06, acc, Math.max(2, S * 0.025))
        c.restore()
      }
      // 击打闪光
      for (const th of hits) {
        const d = m.T - th
        if (d >= 0 && d < 0.25) {
          c.save()
          c.globalCompositeOperation = 'lighter'
          glow(c, px - S * 0.5, py + S * 0.2, S * (0.6 + d * 2), '#FFF4C8', 0.8 * (1 - d / 0.25))
          c.restore()
        }
      }
      // 炸开：碎片 + 糖果 + 彩屑
      const db = m.T - burst
      if (db > 0) {
        const g = h * 0.95
        for (let i = 0; i < 5; i++) {
          const a0 = -Math.PI / 2 + (i * TAU) / 5
          const vx = Math.cos(a0) * S * 3.2
          const vy = Math.sin(a0) * S * 3.2 - S * 1.5
          const qx = px + vx * db
          const qy = py + vy * db + g * 0.5 * db * db
          if (qy > h + S) continue
          c.save()
          c.translate(qx, qy)
          c.rotate(a0 + db * (i % 2 ? 6 : -6))
          c.beginPath()
          c.moveTo(0, -S * 0.5)
          c.lineTo(S * 0.22, S * 0.1)
          c.lineTo(-S * 0.22, S * 0.1)
          c.closePath()
          c.fillStyle = CANDY[i % CANDY.length]
          c.fill()
          c.restore()
        }
        for (let i = 0; i < 26; i++) {
          const a0 = -Math.PI / 2 + (hash(i, 97) - 0.5) * Math.PI * 1.5
          const sp = S * (2 + hash(i, 98) * 3.5)
          const qx = px + Math.cos(a0) * sp * db
          const qy = py + Math.sin(a0) * sp * db + g * 0.5 * db * db
          if (qy > h + S) continue
          const cs = S * (0.09 + hash(i, 99) * 0.05)
          const col = CANDY[i % CANDY.length]
          c.save()
          c.translate(qx, qy)
          c.rotate(db * (3 + hash(i, 100) * 5) + i)
          c.beginPath()
          c.moveTo(-cs, 0)
          c.lineTo(-cs * 1.9, -cs * 0.6)
          c.lineTo(-cs * 1.9, cs * 0.6)
          c.closePath()
          c.moveTo(cs, 0)
          c.lineTo(cs * 1.9, -cs * 0.6)
          c.lineTo(cs * 1.9, cs * 0.6)
          c.closePath()
          c.fillStyle = shade(col, -0.15)
          c.fill()
          c.beginPath()
          c.ellipse(0, 0, cs * 1.05, cs * 0.75, 0, 0, TAU)
          c.fillStyle = col
          c.fill()
          c.fillStyle = 'rgba(255,255,255,0.45)'
          c.fillRect(-cs * 0.35, -cs * 0.75, cs * 0.25, cs * 1.5)
          c.restore()
        }
        confettiFall(c, 60, 0, -h * 0.4, w, h * 1.4, db + 2, u * 1.3, 101, CANDY, m.A * clamp(db / 0.3))
        if (db < 0.3) {
          c.save()
          c.globalCompositeOperation = 'lighter'
          glow(c, px, py, S * (1 + db * 6), '#FFFFFF', 0.9 * (1 - db / 0.3))
          c.restore()
        }
        // 大字
        const kt = E.outBack(clamp((db - 0.2) / 0.45))
        const s = m.s('text')
        if (kt > 0 && s) {
          const fs0 = m.P ? u * 14 : u * 14
          const fs = Math.min(fs0, (fs0 * z.W * 0.9) / Math.max(1, measure(c, s, { size: fs0, weight: 900, fam: 'impact' })))
          const ty = m.P ? h * 0.5 : h * 0.52
          c.save()
          c.translate(w / 2, ty)
          c.rotate(-0.05)
          c.scale(kt, kt)
          text(c, s, 0, 0, { size: fs, weight: 900, fam: 'impact', color: '#FFD34D', stroke: shade(acc, -0.35), sw: fs * 0.16, shadow: 'rgba(0,0,0,0.4)', blur: fs * 0.12 })
          c.restore()
        }
      }
      c.restore()
    }
  }),

  motion({
    id: 'bd-wish-list',
    name: '心愿清单',
    cat: 'birthday',
    sec: 8,
    build: 3,
    note: '手账心愿清单：一页带线圈装订的横线笔记纸（左侧红色页边线、右上角贴一截半透明和纸胶带）微斜着滑进来，手写标题「18 岁心愿清单」，下面一条条心愿依次写出，前面是手画的方框；然后已完成的心愿一个个被打上手写对勾、文字后面刷上一道荧光笔，最后一条留着空框、旁边小字「进行中…」一闪一闪。年度总结、生日愿望、目标打卡、成长记录用',
    params: [P.text('title', '标题', '18 岁心愿清单'), P.text('text', '心愿（分号分隔，最后一条为进行中）', '去一次海边看日出；考上理想的大学；学会弹一首吉他曲；带爸妈去旅行；成为更好的自己'), P.text('doing', '进行中提示', '进行中…'), P.accent('#FF5C8A')],
    draw(m) {
      const { c, w, h } = m
      const acc = m.col('accent', '#FF5C8A')
      const list = items(m.s('text'), 6)
      const kIn = m.k(0, 0.6, E.out3)
      if (kIn <= 0 || !list.length) return
      const PW = m.P ? w * 0.84 : h * 0.68
      const fs = PW * 0.058
      const lh = fs * 2.1
      const PH = fs * 4.6 + list.length * lh + fs * 1.4
      const cx = m.P ? w / 2 : w * 0.5
      const cy = m.P ? h * 0.44 : h * 0.5
      const x0 = cx - PW / 2
      const y0 = cy - PH / 2
      c.save()
      c.globalAlpha = m.A * clamp(kIn * 1.4)
      c.translate(cx, cy + (1 - kIn) * h * 0.3)
      c.rotate(-0.025 - (1 - kIn) * 0.12)
      c.translate(-cx, -cy)
      // 纸
      shadow(c, 'rgba(0,0,0,0.38)', PW * 0.05, PW * 0.015)
      fillRR(c, x0, y0, PW, PH, PW * 0.015, '#FFFDF4')
      noShadow(c)
      c.beginPath()
      for (let y = y0 + fs * 4.2; y < y0 + PH - fs * 0.5; y += lh) {
        c.moveTo(x0 + PW * 0.04, y + lh * 0.72)
        c.lineTo(x0 + PW * 0.96, y + lh * 0.72)
      }
      c.strokeStyle = 'rgba(80,140,220,0.28)'
      c.lineWidth = Math.max(1, PW * 0.0025)
      c.stroke()
      line(c, x0 + PW * 0.12, y0 + fs * 1.6, x0 + PW * 0.12, y0 + PH, 'rgba(230,70,80,0.45)', Math.max(1, PW * 0.003))
      // 线圈
      for (let i = 0; i < 11; i++) {
        const rx = x0 + PW * (0.08 + i * 0.084)
        dot(c, rx, y0 + fs * 0.75, fs * 0.17, 'rgba(60,50,40,0.55)')
        c.beginPath()
        c.ellipse(rx, y0 + fs * 0.3, fs * 0.14, fs * 0.55, 0, Math.PI * 0.6, Math.PI * 2.4)
        c.strokeStyle = '#9EA4AF'
        c.lineWidth = Math.max(1.5, fs * 0.12)
        c.stroke()
      }
      // 和纸胶带
      c.save()
      c.translate(x0 + PW * 0.9, y0 + fs * 1.3)
      c.rotate(0.6)
      fillRR(c, -PW * 0.12, -fs * 0.45, PW * 0.24, fs * 0.9, 0, rgba(acc, 0.45))
      c.beginPath()
      for (let i = 0; i < 6; i++) {
        c.moveTo(-PW * 0.1 + i * PW * 0.04, -fs * 0.45)
        c.lineTo(-PW * 0.12 + i * PW * 0.04, fs * 0.45)
      }
      c.strokeStyle = 'rgba(255,255,255,0.45)'
      c.lineWidth = Math.max(1, fs * 0.12)
      c.stroke()
      c.restore()
      // 标题（从左往右写出）
      const title = m.s('title')
      const kT = m.k(0.5, 0.6, E.io2)
      const tfs = fs * 1.5
      if (kT > 0 && title) {
        const tw = Math.min(PW * 0.76, measure(c, title, { size: tfs, weight: 700, fam: 'hand' }))
        c.save()
        c.beginPath()
        c.rect(x0 + PW * 0.15, y0 + fs * 1.6, tw * kT + tfs * 0.3, tfs * 1.6)
        c.clip()
        text(c, title, x0 + PW * 0.16, y0 + fs * 2.75, { size: tfs, weight: 700, fam: 'hand', color: '#2B2A33', align: 'left', maxW: PW * 0.76 })
        c.restore()
        line(c, x0 + PW * 0.16, y0 + fs * 3.65, x0 + PW * 0.16 + tw * kT, y0 + fs * 3.65 + Math.sin(kT * 6) * fs * 0.05, rgba(acc, 0.85), Math.max(1.5, fs * 0.12))
      }
      // 心愿条目
      const last = list.length - 1
      list.forEach((s, i) => {
        const t1 = 1 + i * 0.28
        const kw = m.k(t1, 0.45, E.out2)
        if (kw <= 0) return
        const ly = y0 + fs * 4.2 + i * lh + lh * 0.38
        const bx = x0 + PW * 0.16
        const bs = fs * 0.95
        // 手画方框（四笔略微错开）
        c.beginPath()
        const jit = (j: number): number => (hash(i * 9 + j, 111) - 0.5) * bs * 0.12
        c.moveTo(bx + jit(0), ly - bs / 2 + jit(1))
        c.lineTo(bx + bs + jit(2), ly - bs / 2 + jit(3))
        c.lineTo(bx + bs + jit(4), ly + bs / 2 + jit(5))
        c.lineTo(bx + jit(6), ly + bs / 2 + jit(7))
        c.closePath()
        c.strokeStyle = rgba('#2B2A33', 0.85 * kw)
        c.lineWidth = Math.max(1.2, fs * 0.08)
        c.lineJoin = 'round'
        c.stroke()
        // 文字（写出） + 荧光笔
        const tx = bx + bs * 1.6
        const maxW = PW * 0.7
        const tw = Math.min(maxW, measure(c, s, { size: fs, weight: 600, fam: 'hand' }))
        const tc = 1 + list.length * 0.28 + 0.3 + i * 0.35
        const kc = i < last ? m.k(tc, 0.35, E.out2) : 0
        if (kc > 0) {
          const mk = clamp(kc * 1.6 - 0.4)
          fillRR(c, tx - fs * 0.15, ly - fs * 0.38, (tw + fs * 0.3) * mk, fs * 0.82, fs * 0.2, rgba('#FFE45C', 0.6))
        }
        c.save()
        c.beginPath()
        c.rect(tx - fs * 0.2, ly - fs, (tw + fs * 0.4) * kw, fs * 2)
        c.clip()
        text(c, s, tx, ly + fs * 0.04, { size: fs, weight: 600, fam: 'hand', color: kc > 0.5 ? '#55535E' : '#2B2A33', align: 'left', maxW })
        c.restore()
        // 对勾
        if (kc > 0) {
          const q = clamp(kc * 1.4)
          const p0: [number, number] = [bx + bs * 0.15, ly]
          const p1: [number, number] = [bx + bs * 0.45, ly + bs * 0.35]
          const p2: [number, number] = [bx + bs * 1.25, ly - bs * 0.75]
          c.beginPath()
          c.moveTo(p0[0], p0[1])
          if (q < 0.35) c.lineTo(lerp(p0[0], p1[0], q / 0.35), lerp(p0[1], p1[1], q / 0.35))
          else {
            c.lineTo(p1[0], p1[1])
            const r = (q - 0.35) / 0.65
            c.lineTo(lerp(p1[0], p2[0], r), lerp(p1[1], p2[1], r))
          }
          c.strokeStyle = acc
          c.lineWidth = Math.max(2, fs * 0.16)
          c.lineCap = 'round'
          c.stroke()
        }
        // 最后一条：进行中
        if (i === last && m.T > tc) {
          const doing = m.s('doing')
          const blink = 0.45 + 0.55 * Math.abs(Math.sin(m.t * 2.4))
          if (doing) text(c, doing, tx + tw + fs * 0.6, ly + fs * 0.08, { size: fs * 0.82, weight: 700, fam: 'hand', color: acc, align: 'left', a: blink * m.k(tc, 0.4) })
        }
      })
      c.restore()
    }
  }),

  motion({
    id: 'bd-invite-ticket',
    name: '派对邀请票',
    cat: 'birthday',
    sec: 7,
    build: 2.2,
    note: '生日派对邀请票：一张深紫金边的票根从下方翻转着飞上来（两侧内凹圆角、中间一排撕线和半圆缺口），左边主票面写「YOU’RE INVITED」、派对名称、日期时间和地点（带日历/定位小图标），右边副券竖排「ADMIT ONE」、编号和条形码；随后一个红色「VIP」圆章「咚」地盖在副券上，票面定时扫过金光。生日派对邀请、活动预告、聚会通知用',
    params: [P.text('text', '派对名称', '小满的 18 岁生日派对'), P.text('date', '时间', '10月3日 周六 19:00'), P.text('place', '地点', '星光 KTV · 888 包厢'), P.text('no', '编号', 'No.0018'), P.accent('#F5C451')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', GOLD)
      const kIn = m.k(0, 0.8, E.out3)
      if (kIn <= 0) return
      const W = m.P ? z.W : Math.min(w * 0.64, h * 1.15)
      const H = W * (m.P ? 0.52 : 0.42)
      const cx = w / 2
      const cy = m.P ? h * 0.45 : h * 0.48
      const x0 = cx - W / 2
      const y0 = cy - H / 2
      const r = H * 0.1
      const sx = x0 + W * 0.74
      const nr = H * 0.06
      const ticket = (): void => {
        c.beginPath()
        c.moveTo(x0 + r, y0)
        c.lineTo(sx - nr, y0)
        c.arc(sx, y0, nr, Math.PI, 0, true)
        c.lineTo(x0 + W - r, y0)
        c.arc(x0 + W, y0, r, Math.PI, Math.PI / 2, true)
        c.lineTo(x0 + W, y0 + H - r)
        c.arc(x0 + W, y0 + H, r, -Math.PI / 2, -Math.PI, true)
        c.lineTo(sx + nr, y0 + H)
        c.arc(sx, y0 + H, nr, 0, -Math.PI, true)
        c.lineTo(x0 + r, y0 + H)
        c.arc(x0, y0 + H, r, 0, -Math.PI / 2, true)
        c.lineTo(x0, y0 + r)
        c.arc(x0, y0, r, Math.PI / 2, 0, true)
        c.closePath()
      }
      c.save()
      c.globalAlpha = m.A * clamp(kIn * 1.5)
      c.translate(cx, cy + (1 - kIn) * h * 0.5)
      c.rotate(-0.04 - (1 - kIn) * 0.25)
      c.scale(1, lerp(0.3, 1, kIn))
      c.translate(-cx, -cy)
      ticket()
      shadow(c, 'rgba(0,0,0,0.45)', H * 0.12, H * 0.04)
      c.fillStyle = lin(c, x0, y0, x0 + W, y0 + H, ['#3B1450', '#24103A', '#170A26'])
      c.fill()
      noShadow(c)
      c.save()
      c.clip()
      // 底纹：细斜线
      c.beginPath()
      for (let i = -20; i < 60; i++) {
        const xx = x0 + i * H * 0.08
        c.moveTo(xx, y0)
        c.lineTo(xx + H, y0 + H)
      }
      c.strokeStyle = 'rgba(255,255,255,0.03)'
      c.lineWidth = Math.max(1, H * 0.01)
      c.stroke()
      glow(c, x0 + W * 0.3, y0 + H * 0.3, W * 0.5, '#B04CFF', 0.18)
      const q = fract((m.t - 1.2) / 3.6)
      if (m.T > 1.2 && q < 0.3) sheen(c, x0, y0, W, H, q / 0.3, 0, 'rgba(255,230,160,0.22)', 0.18)
      c.restore()
      ticket()
      c.strokeStyle = rgba(acc, 0.9)
      c.lineWidth = Math.max(1.2, H * 0.012)
      c.stroke()
      // 撕线
      line(c, sx, y0 + nr * 1.4, sx, y0 + H - nr * 1.4, rgba(acc, 0.6), Math.max(1, H * 0.01), [H * 0.03, H * 0.025])
      // 主票面
      const L0 = x0 + W * 0.07
      const mw = sx - L0 - W * 0.05
      text(c, 'YOU\u2019RE INVITED', L0, y0 + H * 0.2, { size: H * 0.07, weight: 800, fam: 'en', color: acc, align: 'left', ls: H * 0.025 })
      const title = m.s('text')
      const fs0 = H * 0.15
      const fs = Math.min(fs0, (fs0 * mw) / Math.max(1, measure(c, title, { size: fs0, weight: 900, fam: 'serif' })))
      text(c, title, L0, y0 + H * 0.4, { size: fs, weight: 900, fam: 'serif', color: '#FFFFFF', align: 'left' })
      line(c, L0, y0 + H * 0.54, L0 + mw * 0.85, y0 + H * 0.54, rgba(acc, 0.5), Math.max(1, H * 0.006))
      c.beginPath()
      c.moveTo(L0 + mw * 0.85, y0 + H * 0.54 - H * 0.018)
      c.lineTo(L0 + mw * 0.85 + H * 0.018, y0 + H * 0.54)
      c.lineTo(L0 + mw * 0.85, y0 + H * 0.54 + H * 0.018)
      c.lineTo(L0 + mw * 0.85 - H * 0.018, y0 + H * 0.54)
      c.closePath()
      c.fillStyle = acc
      c.fill()
      const rfs = H * 0.075
      // 日历图标
      const iy1 = y0 + H * 0.68
      strokeRR(c, L0, iy1 - rfs * 0.55, rfs * 1.1, rfs * 1.05, rfs * 0.15, acc, Math.max(1, rfs * 0.1))
      line(c, L0, iy1 - rfs * 0.2, L0 + rfs * 1.1, iy1 - rfs * 0.2, acc, Math.max(1, rfs * 0.1))
      text(c, m.s('date'), L0 + rfs * 1.6, iy1, { size: rfs, weight: 700, fam: 'sans', color: CREAM, align: 'left', maxW: mw - rfs * 1.6 })
      // 定位图标
      const iy2 = y0 + H * 0.84
      c.beginPath()
      c.arc(L0 + rfs * 0.55, iy2 - rfs * 0.15, rfs * 0.42, Math.PI * 0.85, Math.PI * 2.15)
      c.lineTo(L0 + rfs * 0.55, iy2 + rfs * 0.55)
      c.closePath()
      c.strokeStyle = acc
      c.lineWidth = Math.max(1, rfs * 0.1)
      c.stroke()
      dot(c, L0 + rfs * 0.55, iy2 - rfs * 0.15, rfs * 0.13, acc)
      text(c, m.s('place'), L0 + rfs * 1.6, iy2, { size: rfs, weight: 700, fam: 'sans', color: CREAM, align: 'left', maxW: mw - rfs * 1.6 })
      // 副券
      const scx = (sx + x0 + W) / 2
      c.save()
      c.translate(scx - W * 0.075, cy)
      c.rotate(-Math.PI / 2)
      text(c, 'ADMIT ONE', 0, 0, { size: H * 0.085, weight: 900, fam: 'en', color: acc, ls: H * 0.02 })
      c.restore()
      text(c, m.s('no'), scx + W * 0.02, y0 + H * 0.17, { size: H * 0.06, weight: 700, fam: 'mono', color: CREAM })
      // 条形码
      const bx0 = scx - W * 0.03
      const bw = W * 0.1
      let bx = bx0
      c.fillStyle = rgba(CREAM, 0.9)
      for (let i = 0; bx < bx0 + bw; i++) {
        const ww = H * (0.006 + hash(i, 121) * 0.014)
        if (i % 2 === 0) c.fillRect(bx, y0 + H * 0.26, ww, H * 0.32)
        bx += ww + H * 0.006
      }
      // VIP 章
      const ks = m.k(1.6, 0.3, E.in3)
      if (ks > 0) {
        const sc = lerp(1.8, 1, ks)
        const stx = scx + W * 0.005
        const sty = y0 + H * 0.76
        const sr = H * 0.14
        c.save()
        c.globalAlpha *= clamp(ks * 2) * 0.9
        c.translate(stx, sty)
        c.rotate(-0.3)
        c.scale(sc, sc)
        c.strokeStyle = '#FF3B4E'
        c.lineWidth = Math.max(1.5, sr * 0.08)
        c.beginPath()
        c.arc(0, 0, sr, 0, TAU)
        c.stroke()
        c.lineWidth = Math.max(1, sr * 0.035)
        c.beginPath()
        c.arc(0, 0, sr * 0.82, 0, TAU)
        c.stroke()
        text(c, 'VIP', 0, sr * 0.04, { size: sr * 0.7, weight: 900, fam: 'impact', color: '#FF3B4E' })
        c.restore()
      }
      c.restore()
      // 盖章冲击
      const d = m.T - 1.9
      if (d > 0 && d < 0.4) {
        c.save()
        c.globalAlpha = m.A * (1 - d / 0.4)
        c.beginPath()
        c.arc((sx + x0 + W) / 2, y0 + H * 0.76, H * (0.17 + d * 0.8), 0, TAU)
        c.strokeStyle = rgba('#FFFFFF', 0.6)
        c.lineWidth = Math.max(1, u * 0.3)
        c.stroke()
        c.restore()
      }
    }
  }),

  motion({
    id: 'bd-baby-milestone',
    name: '宝宝月龄环',
    cat: 'birthday',
    sec: 8,
    build: 2.4,
    note: '宝宝周岁/月龄纪念：宝宝照片放在一个波浪花边的白色圆框里弹出来，圆框外一圈 12 个月份小圆点按顺序一颗颗点亮（马卡龙色，亮起时弹一下），点到当前月龄时那颗变大、戴上小皇冠并闪光；旁边（竖屏在下方）圆体大字「周岁快乐」，下面身高体重两个小胶囊，周围飘着小云朵和星星。宝宝百天、周岁、成长记录、亲子 vlog 用',
    params: [P.image('img', '宝宝照片'), P.num('months', '月龄（亮几颗）', 12, 1, 12, 1), P.text('text', '大字', '周岁快乐'), P.text('stats', '数据（分号分隔）', '身高 75cm；体重 9.6kg'), P.accent('#7CC6FE')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#7CC6FE')
      const PASTEL = ['#FFB5C8', '#FFD59E', '#FFF0A0', '#BDF0C0', '#A8E6F5', '#C9B8FF']
      const N = Math.round(clamp(m.n('months', 12), 1, 12))
      const R = m.P ? w * 0.27 : h * 0.22
      const cx = m.P ? w / 2 : w * 0.37
      const cy = m.P ? h * 0.37 : h * 0.47
      const kP = m.k(0, 0.6, E.outBack)
      if (kP <= 0) return
      c.save()
      c.globalAlpha = m.A
      // 小云朵 + 星星
      for (let i = 0; i < 2; i++) {
        const sd = i ? 1 : -1
        const fx = cx + sd * R * 1.75 + Math.sin(m.t * 0.6 + i) * R * 0.05
        const fy = cy - R * (i ? 0.9 : 0.55)
        const s = R * 0.22 * clamp(kP)
        c.beginPath()
        c.arc(fx - s * 0.6, fy, s * 0.5, 0, TAU)
        c.moveTo(fx + s * 0.75, fy - s * 0.15)
        c.arc(fx, fy - s * 0.15, s * 0.75, 0, TAU)
        c.moveTo(fx + s * 1.15, fy + s * 0.05)
        c.arc(fx + s * 0.7, fy + s * 0.05, s * 0.45, 0, TAU)
        c.fillStyle = 'rgba(255,255,255,0.92)'
        c.fill()
      }
      for (let i = 0; i < 6; i++) {
        const a = hash(i, 131) * TAU
        const rr2 = R * (1.55 + hash(i, 132) * 0.4)
        const k = Math.max(0, Math.sin(m.t * 2.2 + i * 1.7))
        twinkle(c, cx + Math.cos(a) * rr2, cy + Math.sin(a) * rr2 * 0.85, R * 0.07 * k * clamp(kP), PASTEL[i % PASTEL.length])
      }
      // 花边相框
      c.save()
      c.translate(cx, cy)
      c.scale(kP, kP)
      c.beginPath()
      for (let i = 0; i <= 120; i++) {
        const a = (i / 120) * TAU
        const r = R * 1.1 + R * 0.035 * Math.cos(a * 20)
        if (i) c.lineTo(Math.cos(a) * r, Math.sin(a) * r)
        else c.moveTo(Math.cos(a) * r, Math.sin(a) * r)
      }
      c.closePath()
      shadow(c, 'rgba(0,0,0,0.3)', R * 0.12, R * 0.04)
      c.fillStyle = '#FFFFFF'
      c.fill()
      noShadow(c)
      c.beginPath()
      c.arc(0, 0, R * 1.02, 0, TAU)
      c.strokeStyle = rgba(acc, 0.8)
      c.lineWidth = Math.max(1.5, R * 0.025)
      c.setLineDash([R * 0.05, R * 0.04])
      c.stroke()
      c.setLineDash([])
      photoCircle(c, m.s('img'), 0, 0, R * 0.96, 200)
      c.restore()
      // 月份环
      const RR = R * 1.38
      for (let i = 0; i < 12; i++) {
        const a = -Math.PI / 2 + (i / 12) * TAU
        const px = cx + Math.cos(a) * RR
        const py = cy + Math.sin(a) * RR
        const on = i < N ? E.outBack(clamp((m.T - 0.7 - i * 0.12) / 0.3)) : 0
        const cur = i === N - 1
        const kr = clamp(m.k(0.4 + i * 0.03, 0.3))
        const pr = R * 0.14 * (cur ? 1 + 0.3 * clamp(on) : 1)
        if (kr <= 0) continue
        if (on > 0) {
          dot(c, px, py, pr * Math.max(0.2, on), PASTEL[i % PASTEL.length])
          c.beginPath()
          c.arc(px, py, pr * Math.max(0.2, on), 0, TAU)
          c.strokeStyle = '#FFFFFF'
          c.lineWidth = Math.max(1.5, pr * 0.16)
          c.stroke()
        } else {
          c.beginPath()
          c.arc(px, py, pr * 0.8, 0, TAU)
          c.strokeStyle = rgba('#FFFFFF', 0.7 * kr)
          c.lineWidth = Math.max(1, pr * 0.1)
          c.stroke()
        }
        text(c, String(i + 1), px, py + pr * 0.06, { size: pr * (on > 0 ? 0.95 : 0.8), weight: 900, fam: 'round', color: on > 0 ? '#5A4A6A' : 'rgba(255,255,255,0.8)', a: kr })
        if (cur && on > 0.6) {
          // 小皇冠 + 闪光
          const q = pr * 0.55
          const ky = py - pr * 1.15
          c.beginPath()
          c.moveTo(px - q, ky + q * 0.5)
          c.lineTo(px - q, ky - q * 0.4)
          c.lineTo(px - q * 0.45, ky + q * 0.05)
          c.lineTo(px, ky - q * 0.65)
          c.lineTo(px + q * 0.45, ky + q * 0.05)
          c.lineTo(px + q, ky - q * 0.4)
          c.lineTo(px + q, ky + q * 0.5)
          c.closePath()
          c.fillStyle = GOLD
          c.fill()
          c.strokeStyle = '#FFFFFF'
          c.lineWidth = Math.max(1, q * 0.15)
          c.stroke()
          const k = Math.max(0, Math.sin(m.t * 3)) ** 2
          twinkle(c, px + pr * 0.9, py - pr * 0.8, pr * 0.6 * k, '#FFFFFF')
        }
      }
      // 文案
      const kt = m.k(0.9 + N * 0.12, 0.6, E.outBack)
      const title = m.s('text')
      if (kt > 0 && title) {
        const tx = m.P ? w / 2 : w * 0.73
        const ty = m.P ? cy + RR + R * 0.55 : h * 0.42
        const maxW = m.P ? z.W : w * 0.4
        const fs0 = m.P ? u * 13 : u * 12
        const fs = Math.min(fs0, (fs0 * maxW) / Math.max(1, measure(c, title, { size: fs0, weight: 900, fam: 'round' })))
        c.save()
        c.translate(tx, ty)
        c.scale(kt, kt)
        text(c, title, 0, 0, { size: fs, weight: 900, fam: 'round', color: '#FFFFFF', stroke: acc, sw: fs * 0.2, shadow: 'rgba(0,0,0,0.25)', blur: fs * 0.1, oy: fs * 0.04 })
        c.restore()
        const stats = items(m.s('stats'), 3)
        const sfs = fs * 0.3
        const sws = stats.map((s) => measure(c, s, { size: sfs, weight: 800, fam: 'round' }) + sfs * 1.8)
        const total = sws.reduce((a, b) => a + b, 0) + (stats.length - 1) * sfs * 0.6
        let sx = tx - total / 2
        stats.forEach((s, i) => {
          const kk = E.outBack(clamp((m.T - 1.3 - N * 0.12 - i * 0.12) / 0.4))
          if (kk > 0) {
            c.save()
            c.translate(sx + sws[i] / 2, ty + fs * 0.95)
            c.scale(kk, kk)
            fillRR(c, -sws[i] / 2, -sfs * 0.95, sws[i], sfs * 1.9, sfs * 0.95, PASTEL[(i * 2 + 4) % PASTEL.length])
            text(c, s, 0, sfs * 0.05, { size: sfs, weight: 800, fam: 'round', color: '#4A3E5A' })
            c.restore()
          }
          sx += sws[i] + sfs * 0.6
        })
      }
      c.restore()
    }
  }),

  motion({
    id: 'bd-number-candles',
    name: '数字蜡烛',
    cat: 'birthday',
    sec: 7,
    build: 2.4,
    note: '数字蜡烛：一块奶油蛋糕顶面（边缘一圈奶油滴落）上，两根大号数字造型蜡烛从奶油里慢慢升起——蜡烛表面是斜条纹 + 细碎闪粉 + 立体高光，顶上各一根烛芯；一根火柴从旁边划过、烛芯依次「噗」地点燃，火苗摇曳、照亮周围一圈暖光，蛋糕下方再出现祝福小字。几岁都能改：1 位、2 位、3 位数字都行，生日蛋糕特写、整岁纪念用',
    params: [P.text('age', '数字', '18'), P.text('text', '祝福小字', 'Happy 18th Birthday'), P.color('wax', '蜡烛主色', '#FF7EB3'), P.accent('#FFD34D')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#FFD34D')
      const wax = m.col('wax', '#FF7EB3')
      const age = (m.s('age') || '18').replace(/\s+/g, '').slice(0, 3)
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const fs0 = m.P ? w * 0.5 : h * 0.4
      const tw0 = measure(c, age, { size: fs0, weight: 900, fam: 'round' })
      const fs = Math.min(fs0, (fs0 * (m.P ? w * 0.78 : w * 0.36)) / Math.max(1, tw0))
      const tw = measure(c, age, { size: fs, weight: 900, fam: 'round' })
      const cx = w / 2
      const surf = m.P ? h * 0.58 : h * 0.68
      const SW = Math.max(tw * 1.2, m.P ? w * 0.82 : w * 0.38)
      c.save()
      c.globalAlpha = m.A * kIn
      // 暖光
      const lit0 = 1.9
      const litK = m.k(lit0, 0.6)
      glow(c, cx, surf - fs * 0.8, fs * 1.5, '#FFB347', 0.28 * litK)
      // 蛋糕顶面（在蜡烛后面的部分）
      const er = SW * 0.075
      c.beginPath()
      c.ellipse(cx, surf, SW / 2, er, 0, 0, TAU)
      c.fillStyle = lin(c, 0, surf - er, 0, surf + er, ['#FFFFFF', '#FFF1E2'])
      c.fill()
      // 数字蜡烛：同一个字形 fillText 叠四遍——蜡色、斜条纹图案、闪粉图案、立体明暗渐变（不用离屏合成）
      const rise = m.k(0.4, 1.1, E.out3)
      const LW = Math.ceil(tw + fs * 0.2)
      const LH = Math.ceil(fs * 1.1)
      const pats = candlePatterns(c, fs)
      if (rise > 0) {
        // 字底藏进奶油：只露出顶面以上的部分
        const bottom = surf + er * 0.25
        const top = bottom - LH * 0.86 * rise
        const ty = top - LH * 0.07 + LH / 2
        c.save()
        c.beginPath()
        c.rect(cx - LW, 0, LW * 2, bottom)
        c.clip()
        setFont(c, fs, 900, 'round')
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.fillStyle = wax
        c.fillText(age, cx, ty)
        if (pats) {
          c.fillStyle = pats.stripe
          c.fillText(age, cx, ty)
          c.fillStyle = pats.glitter
          c.fillText(age, cx, ty)
        }
        const gx = cx - LW / 2
        const gy = top - LH * 0.07
        c.fillStyle = lin(c, gx, gy, gx + LW * 0.4, gy + LH, ['rgba(255,255,255,0.35)', 'rgba(255,255,255,0)', 'rgba(0,0,0,0.28)'])
        c.fillText(age, cx, ty)
        c.strokeStyle = rgba(shade(wax, -0.5), 0.35)
        c.lineWidth = Math.max(1, fs * 0.012)
        c.strokeText(age, cx, ty)
        c.restore()
        // 烛芯 + 火苗（每个字符顶上一根）
        const chs = Array.from(age)
        let x = cx - tw / 2
        chs.forEach((ch, i) => {
          const cw = measure(c, ch, { size: fs, weight: 900, fam: 'round' })
          const wx = x + cw / 2
          x += cw
          const wy = top + LH * 0.05
          line(c, wx, wy, wx, wy - fs * 0.07, '#3A2A20', Math.max(1.5, fs * 0.018))
          const ki = m.k(lit0 + i * 0.3, 0.25, E.outBack)
          if (ki > 0 && rise >= 1) flame(c, wx, wy - fs * 0.06, fs * 0.09 * ki, m.t, i * 3.1)
        })
        // 火柴：从左划到右
        const km = m.k(lit0 - 0.3, 0.5 + chs.length * 0.3, E.io2)
        if (km > 0 && km < 1) {
          const mx = lerp(cx - tw / 2 - fs * 0.3, cx + tw / 2 + fs * 0.3, km)
          const my = top - fs * 0.16
          line(c, mx, my, mx + fs * 0.45, my + fs * 0.32, '#E8C890', Math.max(2, fs * 0.022))
          dot(c, mx, my, fs * 0.025, '#C0392B')
          flame(c, mx, my, fs * 0.05, m.t, 9)
        }
      }
      // 蛋糕侧面
      c.fillStyle = lin(c, 0, surf + er, 0, h, [shade(wax, -0.05), shade(wax, -0.35)])
      c.beginPath()
      c.moveTo(cx - SW / 2, surf)
      c.lineTo(cx - SW / 2, surf + er * 2.6)
      c.ellipse(cx, surf + er * 2.6, SW / 2, er, 0, Math.PI, 0, true)
      c.lineTo(cx + SW / 2, surf)
      c.ellipse(cx, surf, SW / 2, er, 0, 0, Math.PI)
      c.closePath()
      c.fill()
      // 奶油前沿 + 滴落，压在蛋糕侧面上
      c.beginPath()
      c.ellipse(cx, surf, SW / 2, er, 0, 0, Math.PI)
      for (let i = 0; i <= 40; i++) {
        const q = 1 - i / 40
        const a = Math.PI * q
        const drip = Math.max(0, Math.sin(i * 1.7) * 0.5 + Math.sin(i * 0.63) * 0.5) * er * 0.9 * Math.sin(a)
        c.lineTo(cx + (Math.cos(a) * SW) / 2, surf + Math.sin(a) * er + er * 0.25 + drip)
      }
      c.closePath()
      c.fillStyle = lin(c, 0, surf, 0, surf + er * 2, ['#FFF6EC', '#FFE4CC'])
      c.fill()
      c.restore()
      // 祝福小字
      const kt = m.k(lit0 + 0.8, 0.6, E.out3)
      const s = m.s('text')
      if (kt > 0 && s) {
        const ty = m.P ? surf + er * 3.6 + u * 9 : Math.min(h * 0.95, surf + er * 3.6 + u * 5)
        const tfs = m.P ? u * 7 : u * 5.5
        text(c, s, cx, ty + (1 - kt) * u * 2, { size: tfs, weight: 700, fam: 'script', color: '#FFFFFF', a: kt * m.A, stroke: rgba(shade(wax, -0.3), 0.9), sw: tfs * 0.12, shadow: HALO, blur: u * 2, maxW: z.W })
      }
      // 点亮时的光
      if (litK > 0) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        glow(c, cx, surf - fs * 0.95, fs * 0.9, acc, 0.12 * litK * m.A)
        c.restore()
      }
    }
  }),

  motion({
    id: 'bd-wish-bubbles',
    name: '许愿泡泡',
    cat: 'birthday',
    sec: 10,
    build: 1,
    note: '许愿泡泡：一颗颗透明肥皂泡从画面下方晃悠悠升起，泡泡边缘是流动的彩虹薄膜色、左上角一点高光，泡泡会轻微变形呼吸；每个大泡泡里装着一个愿望（「暴富」「瘦十斤」「去看海」…），升到顶上「啵」地破掉溅出一圈小水珠，下一个愿望接着冒上来，周围还有一群没字的小泡泡。许愿环节、梦幻 vlog、少女感祝福用',
    params: [P.text('text', '愿望（分号分隔）', '暴富；瘦十斤；去看海；万事顺意；被爱包围；天天开心'), P.accent('#B28CFF')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#B28CFF')
      const list = items(m.s('text'), 8)
      const kIn = m.k(0, 0.6)
      if (kIn <= 0 || !list.length) return
      const n = list.length
      const life = 6.4
      const R0 = m.P ? w * 0.13 : h * 0.12
      const rim = [rgba('#FF8AD8', 0.7), rgba('#8AF0FF', 0.7), rgba('#FFF59A', 0.7), rgba(acc, 0.75), rgba('#FF8AD8', 0.7)]
      c.save()
      c.globalAlpha = m.A * kIn
      // 小泡泡（合批描边）
      c.beginPath()
      for (let i = 0; i < 18; i++) {
        const p = fract(m.t * (0.08 + hash(i, 151) * 0.06) + hash(i, 152))
        const px = z.L + hash(i, 153) * z.W + Math.sin(m.t * 1.3 + i) * u * 2
        const py = h * (1.05 - p * 1.0)
        const pr = u * (0.8 + hash(i, 154) * 1.8)
        c.moveTo(px + pr, py)
        c.arc(px, py, pr, 0, TAU)
      }
      c.strokeStyle = 'rgba(255,255,255,0.55)'
      c.lineWidth = Math.max(1, u * 0.18)
      c.stroke()
      // 许愿大泡泡
      const gap = life / Math.min(n, 4)
      for (let i = 0; i < n; i++) {
        const age = m.t - 0.2 - i * gap * (n > 4 ? 4 / n : 1)
        if (age < 0) continue
        const cyc = Math.floor(age / life)
        const q = (age - cyc * life) / life
        const seed = i + cyc * 13
        const R = R0 * (0.82 + hash(seed, 155) * 0.36)
        // 横向槽位左右交错（0,3,1,4,2,5…），相邻出场的泡泡不会挤在一起
        const half = Math.ceil(n / 2)
        const slot = i % 2 ? half + (i - 1) / 2 : i / 2
        const bx = z.L + R + ((slot + 0.5) / n) * (z.W - R * 2) + (hash(seed, 156) - 0.5) * R * 0.4
        const rq = clamp(q / 0.86)
        const x = bx + Math.sin(age * 1.4 + i) * R * 0.35
        const y = lerp(h + R * 1.2, h * 0.14 + R, E.out2(rq))
        const s = list[(i + cyc * n) % n]
        if (q < 0.86) {
          const br = Math.sin(m.t * 3 + i) * 0.035
          const rx = R * (1 + br)
          const ry = R * (1 - br)
          const kb = E.outBack(clamp(q / 0.06))
          c.save()
          c.translate(x, y)
          c.scale(kb, kb)
          c.beginPath()
          c.ellipse(0, 0, rx, ry, 0, 0, TAU)
          c.fillStyle = radial(c, 0, 0, R * 0.2, R, ['rgba(255,255,255,0.02)', 'rgba(255,255,255,0.05)', 'rgba(200,220,255,0.16)'])
          c.fill()
          const rot = m.t * 0.8 + i
          c.strokeStyle = lin(c, Math.cos(rot) * R, Math.sin(rot) * R, -Math.cos(rot) * R, -Math.sin(rot) * R, rim)
          c.lineWidth = Math.max(1.5, R * 0.05)
          c.stroke()
          c.beginPath()
          c.ellipse(0, 0, rx * 0.92, ry * 0.92, 0, 0, TAU)
          c.strokeStyle = 'rgba(255,255,255,0.2)'
          c.lineWidth = Math.max(1, R * 0.02)
          c.stroke()
          c.beginPath()
          c.ellipse(-R * 0.42, -R * 0.45, R * 0.26, R * 0.12, -0.75, 0, TAU)
          c.fillStyle = 'rgba(255,255,255,0.7)'
          c.fill()
          dot(c, -R * 0.12, -R * 0.66, R * 0.05, 'rgba(255,255,255,0.75)')
          const fs0 = R * 0.42
          const fs = Math.min(fs0, (fs0 * R * 1.45) / Math.max(1, measure(c, s, { size: fs0, weight: 900, fam: 'round' })))
          text(c, s, 0, fs * 0.04, { size: fs, weight: 900, fam: 'round', color: '#FFFFFF', stroke: rgba(shade(acc, -0.45), 0.6), sw: fs * 0.14, shadow: 'rgba(0,0,0,0.35)', blur: fs * 0.2 })
          c.restore()
        } else if (q < 0.98) {
          // 破掉：一圈水珠 + 一道细环
          const pq = (q - 0.86) / 0.12
          const top = h * 0.14 + R
          c.save()
          c.globalAlpha *= 1 - pq
          c.beginPath()
          c.arc(x, top, R * (1 + pq * 0.5), 0, TAU)
          c.strokeStyle = 'rgba(255,255,255,0.6)'
          c.lineWidth = Math.max(1, R * 0.03 * (1 - pq))
          c.stroke()
          c.beginPath()
          for (let j = 0; j < 12; j++) {
            const a = (j / 12) * TAU + hash(j, seed) * 0.4
            const d = R * (1 + E.out3(pq) * 0.7)
            const px = x + Math.cos(a) * d
            const py = top + Math.sin(a) * d + pq * pq * R * 0.6
            const pr = R * 0.035 * (1 - pq * 0.5)
            c.moveTo(px + pr, py)
            c.arc(px, py, pr, 0, TAU)
          }
          c.fillStyle = 'rgba(220,240,255,0.85)'
          c.fill()
          c.restore()
        }
      }
      c.restore()
    }
  }),

  motion({
    id: 'bd-sticker-frame',
    name: '生日贴纸边框',
    cat: 'birthday',
    sec: 8,
    build: 1.8,
    note: '生日 vlog 贴纸边框：画面四周一圈缓慢流动的白色虚线框，四个角依次「啪」地贴上带白色模切描边的贴纸——左上「HBD」泡泡字、右上小蛋糕（蜡烛火苗会动）、左下礼物盒、右下爆炸星「18」徽章，边上再点缀几颗小爱心和星星，贴纸都在轻轻晃；底部中间一个日期小标签。整段生日 vlog 全程挂着当画框、照片排版用',
    params: [P.text('text', '左上大字', 'HBD'), P.text('age', '徽章数字', '18'), P.text('date', '日期标签', '2026.10.03 · MY DAY'), P.accent('#FF5C8A')],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', '#FF5C8A')
      const kIn = m.k(0, 0.5)
      if (kIn <= 0) return
      const S = m.P ? w * 0.17 : h * 0.15
      const inset = u * 3.2
      const DIE = '#FFFFFF'
      c.save()
      c.globalAlpha = m.A * kIn
      // 虚线框（缓慢流动）
      c.save()
      rr(c, inset, inset, w - inset * 2, h - inset * 2, u * 2.4)
      c.setLineDash([u * 2.2, u * 1.4])
      c.lineDashOffset = -m.t * u * 3
      c.strokeStyle = 'rgba(0,0,0,0.22)'
      c.lineWidth = Math.max(2.5, u * 0.75)
      c.stroke()
      c.strokeStyle = 'rgba(255,255,255,0.85)'
      c.lineWidth = Math.max(1.5, u * 0.35)
      c.stroke()
      c.restore()
      // 贴纸：k 弹入 + 轻晃
      const stick = (i: number, x: number, y: number, rot: number, paint: () => void): void => {
        const k = E.outBack(clamp((m.T - 0.3 - i * 0.22) / 0.4))
        if (k <= 0) return
        c.save()
        c.translate(x, y)
        c.rotate(rot + Math.sin(m.t * 1.5 + i * 1.3) * 0.04 + (1 - clamp(k)) * 0.5)
        c.scale(k, k)
        paint()
        c.restore()
      }
      // 先粗白描边再填：模切贴纸
      const die = (lw: number): void => {
        c.save()
        shadow(c, 'rgba(0,0,0,0.3)', lw * 1.2, lw * 0.4)
        c.strokeStyle = DIE
        c.lineWidth = lw
        c.lineJoin = 'round'
        c.stroke()
        c.restore()
        noShadow(c)
      }
      const L = inset + S * 0.75
      const Rr = w - inset - S * 0.75
      const T = inset + S * (m.P ? 1.1 : 0.7)
      const B = h - inset - S * (m.P ? 1.6 : 0.75)
      // 左上：泡泡字
      stick(0, L + S * 0.2, T, -0.12, () => {
        const s = m.s('text') || 'HBD'
        const fs0 = S * 0.62
        const fs = Math.min(fs0, (fs0 * S * 1.9) / Math.max(1, measure(c, s, { size: fs0, weight: 900, fam: 'impact' })))
        text(c, s, 0, 0, { size: fs, weight: 900, fam: 'impact', color: DIE, stroke: DIE, sw: fs * 0.42, shadow: 'rgba(0,0,0,0.3)', blur: fs * 0.12, oy: fs * 0.04 })
        text(c, s, 0, 0, { size: fs, weight: 900, fam: 'impact', color: lin(c, 0, -fs / 2, 0, fs / 2, ['#FFD34D', acc]), stroke: '#3A1F4A', sw: fs * 0.1 })
      })
      // 右上：蛋糕
      stick(1, Rr, T + S * 0.05, 0.1, () => {
        const cw = S * 0.95
        c.beginPath()
        rr(c, -cw / 2, -S * 0.05, cw, S * 0.42, S * 0.08)
        c.rect(-cw * 0.35, -S * 0.3, cw * 0.7, S * 0.3)
        c.rect(-S * 0.03, -S * 0.52, S * 0.06, S * 0.25)
        c.moveTo(S * 0.1, -S * 0.62)
        c.arc(0, -S * 0.62, S * 0.1, 0, TAU)
        die(S * 0.14)
        fillRR(c, -cw / 2, -S * 0.05, cw, S * 0.42, S * 0.08, '#FF9EC4')
        fillRR(c, -cw * 0.35, -S * 0.3, cw * 0.7, S * 0.3, S * 0.05, '#FFE9A8')
        c.beginPath()
        for (let i = 0; i <= 10; i++) {
          const x = -cw / 2 + (i / 10) * cw
          const y = -S * 0.05 + (i % 2 ? S * 0.1 : S * 0.03)
          if (i) c.lineTo(x, y)
          else c.moveTo(x, y)
        }
        c.lineTo(cw / 2, -S * 0.05)
        c.lineTo(-cw / 2, -S * 0.05)
        c.closePath()
        c.fillStyle = '#FFFFFF'
        c.fill()
        fillRR(c, -S * 0.03, -S * 0.52, S * 0.06, S * 0.22, S * 0.02, '#7CC6FE')
        flame(c, 0, -S * 0.5, S * 0.07, m.t, 3)
        c.beginPath()
        for (let i = 0; i < 5; i++) {
          c.moveTo(-cw * 0.3 + i * cw * 0.15 + S * 0.025, S * 0.2)
          c.arc(-cw * 0.3 + i * cw * 0.15, S * 0.2, S * 0.025, 0, TAU)
        }
        c.fillStyle = '#FFFFFF'
        c.fill()
      })
      // 左下：礼物盒
      stick(2, L, B, -0.08, () => {
        const g = S * 0.78
        c.beginPath()
        rr(c, -g / 2, -g * 0.35, g, g * 0.8, g * 0.06)
        c.moveTo(0, -g * 0.35)
        c.ellipse(-g * 0.2, -g * 0.5, g * 0.22, g * 0.14, -0.4, 0, TAU)
        c.moveTo(g * 0.42, -g * 0.5)
        c.ellipse(g * 0.2, -g * 0.5, g * 0.22, g * 0.14, 0.4, 0, TAU)
        die(S * 0.14)
        fillRR(c, -g / 2, -g * 0.2, g, g * 0.65, g * 0.05, '#7C4DFF')
        fillRR(c, -g * 0.55, -g * 0.36, g * 1.1, g * 0.2, g * 0.04, '#9B78FF')
        c.fillStyle = '#FFD34D'
        c.fillRect(-g * 0.08, -g * 0.36, g * 0.16, g * 0.81)
        for (const sd of [-1, 1]) {
          c.beginPath()
          c.ellipse(sd * g * 0.2, -g * 0.5, g * 0.2, g * 0.12, sd * 0.4, 0, TAU)
          c.strokeStyle = '#FFD34D'
          c.lineWidth = Math.max(2, g * 0.08)
          c.stroke()
        }
        dot(c, 0, -g * 0.4, g * 0.08, '#FFC21A')
      })
      // 右下：爆炸星徽章
      stick(3, Rr, B, 0.14, () => {
        const ro = S * 0.6
        star(c, 0, 0, ro, ro * 0.78, 14, 0)
        die(S * 0.14)
        star(c, 0, 0, ro, ro * 0.78, 14, 0)
        c.fillStyle = radial(c, -ro * 0.3, -ro * 0.3, ro * 0.1, ro, [shade(acc, 0.3), acc, shade(acc, -0.3)])
        c.fill()
        c.beginPath()
        c.arc(0, 0, ro * 0.62, 0, TAU)
        c.strokeStyle = 'rgba(255,255,255,0.7)'
        c.lineWidth = Math.max(1, ro * 0.04)
        c.setLineDash([ro * 0.06, ro * 0.05])
        c.stroke()
        c.setLineDash([])
        const a = m.s('age') || '18'
        text(c, a, 0, ro * 0.04, { size: ro * (a.length > 2 ? 0.55 : 0.75), weight: 900, fam: 'impact', color: '#FFFFFF', stroke: shade(acc, -0.45), sw: ro * 0.06 })
      })
      // 点缀：小爱心 + 小星星
      const deco: Array<[number, number, number]> = [
        [L + S * 0.1, (T + B) / 2 - S * 0.3, 0],
        [Rr, (T + B) / 2 + S * 0.2, 1],
        [w / 2 - S * 0.9, inset + S * 0.35, 1],
        [w / 2 + S * 1.1, h - inset - S * 0.5, 0]
      ]
      deco.forEach(([x, y, kind], i) => {
        stick(4 + i, x, y, (i % 2 ? 0.2 : -0.2), () => {
          const s = S * 0.32
          if (kind === 0) heart(c, 0, 0, s * 1.2)
          else star(c, 0, 0, s * 0.6, s * 0.28)
          die(S * 0.1)
          if (kind === 0) heart(c, 0, 0, s * 1.2)
          else star(c, 0, 0, s * 0.6, s * 0.28)
          c.fillStyle = kind === 0 ? '#FF5C8A' : '#FFD34D'
          c.fill()
        })
      })
      // 日期标签
      const kd = m.k(1.6, 0.5, E.out3)
      const ds = m.s('date')
      if (kd > 0 && ds) {
        const fs = m.P ? u * 3.6 : u * 3
        const tw = measure(c, ds, { size: fs, weight: 800, fam: 'en', ls: fs * 0.1 })
        const bw = tw + fs * 2.4
        const bh = fs * 2.2
        const y = h - inset - bh / 2 - u * 1.5 + (1 - kd) * u * 3
        c.save()
        c.globalAlpha *= kd
        fillRR(c, w / 2 - bw / 2, y - bh / 2, bw, bh, bh / 2, 'rgba(20,16,28,0.6)')
        strokeRR(c, w / 2 - bw / 2, y - bh / 2, bw, bh, bh / 2, 'rgba(255,255,255,0.5)', 1)
        text(c, ds, w / 2, y + fs * 0.04, { size: fs, weight: 800, fam: 'en', color: '#FFFFFF', ls: fs * 0.1 })
        c.restore()
      }
      c.restore()
    }
  })
  // C-NEXT
]

export const BIRTHDAY: MotionAssetDef[] = [...BIRTHDAY_A, ...BIRTHDAY_B, ...BIRTHDAY_C]
