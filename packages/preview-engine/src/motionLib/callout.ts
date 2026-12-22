/**
 * 元件 · 提示角标（cal-）：看这里 / 划重点 / 敲黑板 / 前方高能 / 圈重点 / 引线标注 / 便利贴……
 * 口播时「指一下画面里某个东西」或在角落提个醒用的小元件。
 * 指向类的有一个目标点（px / py，画面比例 0..1），箭头、圈、引线都会自动朝它；标签会自己避开画面边缘。
 * 每个是独立设计，文字一律带描边 / 底板 / HALO；参数名避开外层通用控制。
 */
import type { MotionAssetDef } from '../motion'
import {
  E,
  HALO,
  P,
  clamp,
  dot,
  fillRR,
  glass,
  glow,
  hash,
  icon,
  lerp,
  lin,
  measure,
  mixColor,
  motion,
  onColor,
  para,
  pill,
  polyline,
  radial,
  rgba,
  scribbleArrow,
  scribbleRing,
  shade,
  sheen,
  spring,
  strokeRR,
  text,
  typed,
  zone,
  type C,
  type M
} from './kit'

const INK = '#14161C'

/** 目标点参数 */
const at = (dx: number, dy: number): Array<ReturnType<typeof P.num>> => [P.num('px', '目标点 · 横向', dx, 0.04, 0.96, 0.01), P.num('py', '目标点 · 纵向', dy, 0.04, 0.96, 0.01)]

/** 目标点像素坐标 */
function TP(m: M, dx: number, dy: number): [number, number] {
  return [m.w * clamp(m.n('px', dx), 0.02, 0.98), m.h * clamp(m.n('py', dy), 0.02, 0.98)]
}

/** 元件尺寸基准：竖屏略放大 */
const S = (m: M): number => m.u * (m.P ? 1.7 : 1.5)

/** 把一个宽 w 高 h、中心在 (x, y) 的块挪回安全区 */
function keepIn(m: M, x: number, y: number, w: number, h: number): [number, number] {
  const z = zone(m)
  const top = m.h * 0.06
  const bot = m.h * 0.94
  return [clamp(x, z.L + w / 2, z.R - w / 2), clamp(y, top + h / 2, bot - h / 2)]
}

/** 两圈向外扩散的脉冲环 */
function pulse(c: C, x: number, y: number, r: number, t: number, col: string, lw: number): void {
  for (let i = 0; i < 2; i++) {
    const k = (t * 0.9 + i * 0.5) % 1
    c.strokeStyle = rgba(col, (1 - k) * 0.85)
    c.lineWidth = lw
    c.beginPath()
    c.arc(x, y, r * (1 + k * 1.4), 0, Math.PI * 2)
    c.stroke()
  }
}

/** 卡通指向手（指尖在 (0, -H/2) 朝上）：先整体描黑边再填白，形状自然连成一体 */
function drawHand(c: C, H: number, cuff: string): void {
  const parts: Array<[number, number, number, number, number]> = [
    [-0.11, -0.5, 0.22, 0.56, 0.11],
    [-0.3, -0.1, 0.6, 0.44, 0.15],
    [-0.42, -0.02, 0.26, 0.2, 0.1],
    [-0.25, 0.3, 0.5, 0.16, 0.04]
  ]
  const shape = (fill: string | null, lw: number): void => {
    parts.forEach(([x, y, w, h, r], i) => {
      if (fill) fillRR(c, x * H, y * H, w * H, h * H, r * H, i === 3 ? cuff : fill)
      else strokeRR(c, x * H, y * H, w * H, h * H, r * H, INK, lw)
    })
  }
  c.save()
  c.shadowColor = 'rgba(0,0,0,0.45)'
  c.shadowBlur = H * 0.08
  c.shadowOffsetY = H * 0.03
  shape(null, H * 0.07)
  c.restore()
  shape('#FFFFFF', 0)
  c.strokeStyle = rgba(INK, 0.55)
  c.lineWidth = Math.max(1.5, H * 0.025)
  c.lineCap = 'round'
  for (let i = 0; i < 3; i++) {
    const x = (-0.02 + i * 0.1) * H
    c.beginPath()
    c.moveTo(x, -0.02 * H)
    c.lineTo(x, 0.12 * H)
    c.stroke()
  }
}

/** 四角十字星 */
function sparkle(c: C, x: number, y: number, r: number, col: string): void {
  if (r <= 0) return
  c.fillStyle = col
  c.beginPath()
  c.moveTo(x, y - r)
  c.quadraticCurveTo(x, y, x + r, y)
  c.quadraticCurveTo(x, y, x, y + r)
  c.quadraticCurveTo(x, y, x - r, y)
  c.quadraticCurveTo(x, y, x, y - r)
  c.fill()
}

const CALLOUT_A: MotionAssetDef[] = [
  motion({
    id: 'cal-look-here',
    name: '看这里 手绘箭头',
    cat: 'callout',
    sec: 4,
    build: 1.4,
    note: '目标点先「啵」地亮起一个圆点和两圈扩散的脉冲环，一根手绘弯箭头从标签那边一笔画向目标，箭头头部两笔落下；旁边手写体「看这里！」带粗描边一个字一个字写出来，下面一道荧光黄的手绘下划线。拖动目标点就能指向画面里任何东西：产品细节、屏幕上的按钮、地图位置',
    params: [
      P.text('text', '文字', '看这里！'),
      ...at(0.66, 0.4),
      P.pick('dir', '标签在', 'auto', [
        ['auto', '自动'],
        ['l', '左下'],
        ['r', '右下']
      ]),
      P.accent('#FFE14D')
    ],
    draw(m) {
      const { c, t } = m
      const acc = m.col('accent', '#FFE14D')
      const s = S(m)
      const [tx, ty] = TP(m, 0.66, 0.4)
      const d0 = m.s('dir', 'auto')
      const left = d0 === 'l' || (d0 === 'auto' && tx > m.w * 0.5)
      const fsz = s * 6.2
      const label = m.s('text')
      const lw0 = measure(c, label, { size: fsz, weight: 900, fam: 'hand' })
      const [lx, ly] = keepIn(m, tx + (left ? -1 : 1) * (s * 20 + lw0 / 2), ty + s * 17, lw0 + s * 4, fsz * 1.6)
      const kd = m.k(0, 0.35, E.outBack)
      if (kd <= 0) return
      // 目标点
      pulse(c, tx, ty, s * 2.4, t, acc, Math.max(2, s * 0.5))
      dot(c, tx, ty, s * 1.6 * kd, rgba('#000000', 0.35))
      dot(c, tx, ty, s * 1.1 * kd, acc)
      // 箭头：从标签边缘画到目标附近
      const ax0 = lx + (left ? 1 : -1) * (lw0 / 2 - s * 2)
      const ay0 = ly - fsz * 0.75
      const ang = Math.atan2(ty - ay0, tx - ax0)
      const ax1 = tx - Math.cos(ang) * s * 4.2
      const ay1 = ty - Math.sin(ang) * s * 4.2
      const ka = m.k(0.25, 0.6, E.io2)
      c.save()
      c.shadowColor = HALO
      c.shadowBlur = s * 1.2
      scribbleArrow(c, ax0, ay0, ax1, ay1, left ? -0.28 : 0.28, ka, '#FFFFFF', Math.max(3, s * 0.95))
      c.restore()
      // 标签
      const kt = m.k(0.55, 0.5, E.lin)
      text(c, typed(label, kt), lx - lw0 / 2, ly, { size: fsz, weight: 900, fam: 'hand', color: '#FFFFFF', align: 'left', stroke: INK, sw: s * 1.3, shadow: HALO, blur: s })
      const ku = m.k(0.95, 0.4, E.out3)
      if (ku > 0) {
        const pts: Array<[number, number]> = []
        for (let i = 0; i <= 16; i++) {
          const q = i / 16
          pts.push([lx - lw0 / 2 + q * lw0, ly + fsz * 0.62 + Math.sin(q * 9) * s * 0.35 - q * s * 0.6])
        }
        polyline(c, pts, ku, rgba(acc, 0.9), Math.max(3, s * 1.0), true)
      }
    }
  }),
  motion({
    id: 'cal-key-point',
    name: '划重点 荧光笔',
    cat: 'callout',
    sec: 4,
    build: 1.6,
    note: '一支画出来的荧光笔从左往右拖过，身后留下一道半透明、边缘毛糙的荧光黄色块；色块上面压着粗黑「划重点」大字（带白描边），笔走完后右上角弹出一枚红色小印「必考」，几根强调短线「唰」地闪一下。知识口播、考试技巧、开会要点、「这个一定要记住」',
    params: [P.text('text', '文字', '划重点'), P.text('tag', '小印', '必考'), ...at(0.24, 0.2), P.accent('#FFE14D')],
    draw(m) {
      const { c } = m
      const acc = m.col('accent', '#FFE14D')
      const s = S(m)
      const label = m.s('text')
      const fsz = s * 7
      const tw = measure(c, label, { size: fsz, weight: 900, fam: 'sans' })
      const W = tw + s * 6
      const H = fsz * 1.25
      const [p0x, p0y] = TP(m, 0.24, 0.2)
      const [cx, cy] = keepIn(m, p0x, p0y, W + s * 8, H + s * 8)
      const x0 = cx - W / 2
      const ka = m.k(0, 0.3, E.out3)
      if (ka <= 0) return
      const km = m.k(0.1, 0.7, E.io2)
      // 荧光块（毛糙边）
      if (km > 0) {
        c.save()
        c.globalAlpha *= 0.82
        c.fillStyle = acc
        c.beginPath()
        const xe = x0 + W * km
        c.moveTo(x0, cy - H * 0.38)
        for (let i = 0; i <= 14; i++) {
          const q = i / 14
          c.lineTo(lerp(x0, xe, q), cy - H * 0.38 + (hash(i, 3) - 0.5) * s * 0.9)
        }
        c.lineTo(xe + s * 0.6, cy)
        for (let i = 14; i >= 0; i--) {
          const q = i / 14
          c.lineTo(lerp(x0, xe, q), cy + H * 0.42 + (hash(i, 7) - 0.5) * s * 0.9)
        }
        c.closePath()
        c.fill()
        c.restore()
      }
      // 字
      const kt = m.k(0.2, 0.4, E.out3)
      text(c, label, cx, cy + s * 0.2, { size: fsz, weight: 900, fam: 'sans', color: INK, stroke: '#FFFFFF', sw: s * 1.1, a: kt, shadow: HALO, blur: s * 0.8 })
      // 荧光笔
      if (km > 0 && km < 1.0) {
        const px = x0 + W * km
        c.save()
        c.translate(px, cy + H * 0.1)
        c.rotate(-0.75)
        fillRR(c, -s * 0.9, -s * 9.4, s * 1.8, s * 7.2, s * 0.5, '#2B2F38')
        fillRR(c, -s * 0.95, -s * 2.4, s * 1.9, s * 1.6, s * 0.2, shade(acc, -0.1))
        c.fillStyle = shade(acc, -0.15)
        c.beginPath()
        c.moveTo(-s * 0.8, -s * 0.8)
        c.lineTo(s * 0.8, -s * 0.8)
        c.lineTo(s * 0.35, 0)
        c.lineTo(-s * 0.35, 0)
        c.closePath()
        c.fill()
        c.restore()
      }
      // 小印 + 强调短线
      const ks = m.k(0.85, 0.4, E.outBack)
      if (ks > 0 && m.s('tag')) {
        c.save()
        c.translate(x0 + W - s * 1.2, cy - H * 0.62)
        c.rotate(0.18)
        c.scale(ks, ks)
        pill(c, m.s('tag'), 0, 0, { size: s * 2.9, bg: '#E5383B', color: '#FFFFFF', weight: 900, padX: s * 1.1, h: s * 4.4, align: 'center', stroke: '#FFFFFF' })
        c.restore()
      }
      const kl = m.k(0.9, 0.5, E.out3)
      if (kl > 0 && kl < 1) {
        for (let i = 0; i < 3; i++) {
          const a = -Math.PI * 0.85 + i * 0.32
          const r0 = s * 3.5 + kl * s * 1.5
          const ox = x0 - s * 0.5
          const oy = cy - H * 0.5
          c.strokeStyle = rgba('#FFFFFF', 1 - kl)
          c.lineWidth = Math.max(2, s * 0.6)
          c.lineCap = 'round'
          c.beginPath()
          c.moveTo(ox + Math.cos(a) * r0, oy + Math.sin(a) * r0)
          c.lineTo(ox + Math.cos(a) * (r0 + s * 2.2), oy + Math.sin(a) * (r0 + s * 2.2))
          c.stroke()
        }
      }
    }
  }),
  motion({
    id: 'cal-knock-board',
    name: '敲黑板',
    cat: 'callout',
    sec: 5,
    build: 1.4,
    note: '一块木框小黑板挂牌弹出来，上面粉笔字「敲黑板！」；一根教鞭从右上方伸过来「哒哒哒」连敲三下，每敲一下黑板跟着一震、敲击点冒出一小团粉笔灰，之后每隔两秒多再敲两下提醒。老师讲课、知识口播的重点提醒、「接下来这段很重要」',
    params: [P.text('text', '文字', '敲黑板！'), ...at(0.24, 0.22), P.accent('#2F5D50')],
    draw(m) {
      const { c, T } = m
      const board = m.col('accent', '#2F5D50')
      const s = S(m)
      const label = m.s('text')
      const fsz = s * 5.6
      const tw = measure(c, label, { size: fsz, weight: 700, fam: 'hand' })
      const W = tw + s * 7
      const H = fsz * 2.0
      const [p0x, p0y] = TP(m, 0.24, 0.22)
      const [cx, cy] = keepIn(m, p0x, p0y, W + s * 10, H + s * 10)
      const ka = m.k(0, 0.45, E.outBack)
      if (ka <= 0) return
      const taps = [0.6, 0.92, 1.24]
      for (let n = 0; n < 6; n++) taps.push(3.4 + n * 2.6, 3.7 + n * 2.6)
      let since = 9
      for (const tp of taps) if (T >= tp) since = T - tp
      const hit = since < 0.25 ? Math.exp(-since * 18) : 0
      c.save()
      c.translate(cx, cy)
      c.scale(ka, ka)
      c.rotate(-0.03 + hit * 0.025 * Math.sin(since * 80))
      // 挂绳
      c.strokeStyle = '#C9B48A'
      c.lineWidth = Math.max(1.5, s * 0.3)
      c.beginPath()
      c.moveTo(-W * 0.28, -H / 2)
      c.lineTo(0, -H / 2 - s * 4)
      c.lineTo(W * 0.28, -H / 2)
      c.stroke()
      dot(c, 0, -H / 2 - s * 4, s * 0.6, '#8A7350')
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.45)'
      c.shadowBlur = s * 2
      c.shadowOffsetY = s * 0.6
      fillRR(c, -W / 2 - s * 1.1, -H / 2 - s * 1.1, W + s * 2.2, H + s * 2.2, s * 0.8, '#8B5A2B')
      c.restore()
      fillRR(c, -W / 2 - s * 1.1, -H / 2 - s * 1.1, W + s * 2.2, s * 0.5, [s * 0.8, s * 0.8, 0, 0], 'rgba(255,255,255,0.18)')
      fillRR(c, -W / 2, -H / 2, W, H, s * 0.3, board)
      // 擦痕
      c.fillStyle = 'rgba(255,255,255,0.05)'
      for (let i = 0; i < 5; i++) c.fillRect(-W / 2 + hash(i, 1) * W * 0.7, -H / 2 + hash(i, 2) * H * 0.8, W * 0.25, s * 0.8)
      text(c, label, 0, s * 0.3, { size: fsz, weight: 700, fam: 'hand', color: 'rgba(250,250,240,0.95)' })
      fillRR(c, -tw / 2, fsz * 0.62, tw * m.k(0.5, 0.4, E.out3), Math.max(2, s * 0.35), s * 0.2, 'rgba(255,230,120,0.85)')
      c.restore()
      // 教鞭
      const ex = cx + W * 0.36 * ka
      const ey = cy - H * 0.32 * ka
      const kp = m.k(0.3, 0.3, E.out3)
      if (kp > 0) {
        const lift = 0.22 * (1 - Math.exp(-since * 14))
        const ang = -0.5 - lift - (1 - kp) * 0.6
        const L = s * 15
        c.save()
        c.translate(ex, ey)
        c.rotate(ang)
        c.globalAlpha *= kp
        c.fillStyle = '#6B4423'
        c.beginPath()
        c.moveTo(0, -s * 0.35)
        c.lineTo(L, -s * 0.75)
        c.lineTo(L, s * 0.75)
        c.lineTo(0, s * 0.35)
        c.closePath()
        c.fill()
        fillRR(c, -s * 0.2, -s * 0.45, s * 1.6, s * 0.9, s * 0.4, '#1E1E1E')
        fillRR(c, L - s * 4, -s * 0.8, s * 4, s * 1.6, s * 0.4, '#3A2715')
        c.restore()
      }
      // 粉笔灰
      if (since < 0.6) {
        const k = since / 0.6
        for (let i = 0; i < 9; i++) {
          const a = -Math.PI * 0.2 - hash(i, 4) * Math.PI * 0.9
          const d = s * (1 + k * (3 + hash(i, 5) * 3))
          dot(c, ex + Math.cos(a) * d, ey + Math.sin(a) * d + k * k * s * 2, s * (0.3 + hash(i, 6) * 0.35) * (1 - k * 0.5), rgba('#F5F5EC', (1 - k) * 0.85))
        }
      }
    }
  }),
  motion({
    id: 'cal-circle-mark',
    name: '红笔圈重点',
    cat: 'callout',
    sec: 4.5,
    build: 1.5,
    note: '红色马克笔在目标位置一笔画出一个歪歪的椭圆圈（起笔落笔错开、像真的手画），圈完后从圈边甩出一根短手绘箭头，箭头尾巴上手写「重点在这」带白描边；圈住之后轻轻呼吸。可调目标点和圈的大小：圈出画面里的某个物件、文字、数据、人物',
    params: [P.text('text', '文字', '重点在这'), ...at(0.6, 0.42), P.num('rw', '圈的大小', 12, 4, 40, 0.5), P.num('ratio', '圈的扁度', 0.62, 0.3, 1.2, 0.01), P.accent('#FF3B30')],
    draw(m) {
      const { c, t } = m
      const red = m.col('accent', '#FF3B30')
      const s = S(m)
      const [tx, ty] = TP(m, 0.6, 0.42)
      const rx = s * m.n('rw', 12)
      const ry = rx * m.n('ratio', 0.62)
      const kr = m.k(0, 0.7, E.io2)
      if (kr <= 0) return
      const br = kr >= 1 ? 1 + Math.sin(t * 3) * 0.025 : 1
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.35)'
      c.shadowBlur = s * 0.8
      scribbleRing(c, tx, ty, rx * br, ry * br, kr, red, Math.max(3, s * 0.9), 5)
      c.restore()
      const label = m.s('text')
      const fsz = s * 5.2
      const lw = measure(c, label, { size: fsz, weight: 900, fam: 'hand' })
      const left = tx > m.w * 0.55
      const ax0 = tx + (left ? -1 : 1) * rx * 0.78
      const ay0 = ty + ry * 0.7
      const [lx, ly] = keepIn(m, ax0 + (left ? -1 : 1) * (s * 9 + lw / 2), ay0 + s * 9, lw + s * 2, fsz * 1.4)
      const ka = m.k(0.65, 0.4, E.io2)
      scribbleArrow(c, lx + (left ? 1 : -1) * (lw / 2) * 0.6, ly - fsz * 0.7, ax0, ay0 + s * 0.8, left ? 0.22 : -0.22, ka, red, Math.max(3, s * 0.85))
      const kt = m.k(0.85, 0.45, E.lin)
      text(c, typed(label, kt), lx - lw / 2, ly, { size: fsz, weight: 900, fam: 'hand', color: red, align: 'left', stroke: '#FFFFFF', sw: s * 1.1, shadow: HALO, blur: s * 0.8 })
    }
  }),
  motion({
    id: 'cal-high-energy',
    name: '前方高能 警报灯',
    cat: 'callout',
    sec: 4,
    build: 1.2,
    note: '一盏红色警报灯从上面掉下来弹一下，灯罩里两道光束开始旋转扫射（加色发光）；下面挂着黄黑警示斜纹边框的横幅，粗黑「前方高能」，整条横幅随警报节奏一闪一闪、两边各一个闪烁的感叹号。综艺高能预警、反转前提示、精彩片段预告、「注意看接下来」',
    params: [P.text('text', '文字', '前方高能'), ...at(0.5, 0.17), P.accent('#FFD60A')],
    draw(m) {
      const { c, t, T } = m
      const yel = m.col('accent', '#FFD60A')
      const s = S(m)
      const label = m.s('text')
      const fsz = s * 5.4
      const tw = measure(c, label, { size: fsz, weight: 900, fam: 'sans', ls: s * 0.4 })
      const W = tw + s * 15
      const H = fsz * 1.7
      const [p0x, p0y] = TP(m, 0.5, 0.17)
      const [cx, cy] = keepIn(m, p0x, p0y + s * 3, W, H + s * 12)
      const by = cy + s * 3
      const kd = m.k(0, 0.5, E.outBack)
      if (kd <= 0) return
      const lx = cx
      const ly = by - H / 2 - s * 3.2 - (1 - kd) * s * 20
      // 光束
      if (T > 0.35) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        for (let i = 0; i < 2; i++) {
          const a = t * 4 + i * Math.PI
          const L = s * 26
          const g = c.createRadialGradient(lx, ly, 0, lx, ly, L)
          g.addColorStop(0, 'rgba(255,60,40,0.55)')
          g.addColorStop(1, 'rgba(255,60,40,0)')
          c.fillStyle = g
          c.beginPath()
          c.moveTo(lx, ly)
          c.arc(lx, ly, L, a - 0.28, a + 0.28)
          c.closePath()
          c.fill()
        }
        c.restore()
      }
      // 横幅
      const kb = m.k(0.2, 0.4, E.outBack)
      if (kb > 0) {
        const fl = T > 0.6 && Math.sin(t * 8) > 0.6 ? 1 : 0
        c.save()
        c.translate(cx, by)
        c.scale(kb, kb)
        c.save()
        c.shadowColor = 'rgba(0,0,0,0.5)'
        c.shadowBlur = s * 2
        fillRR(c, -W / 2, -H / 2, W, H, s * 0.9, INK)
        c.restore()
        // 斜纹边
        c.save()
        c.beginPath()
        c.rect(-W / 2, -H / 2, W, H)
        c.clip()
        fillRR(c, -W / 2, -H / 2, W, H, s * 0.9, yel)
        c.fillStyle = INK
        const st = s * 2.2
        const off = (t * s * 6) % (st * 2)
        for (let x = -W / 2 - H + off - st * 2; x < W / 2 + H; x += st * 2) {
          c.beginPath()
          c.moveTo(x, H / 2)
          c.lineTo(x + st, H / 2)
          c.lineTo(x + st + H, -H / 2)
          c.lineTo(x + H, -H / 2)
          c.closePath()
          c.fill()
        }
        c.restore()
        const ins = s * 1.0
        fillRR(c, -W / 2 + ins, -H / 2 + ins, W - ins * 2, H - ins * 2, s * 0.5, fl ? '#FF3B30' : yel)
        text(c, label, 0, s * 0.2, { size: fsz, weight: 900, fam: 'sans', color: fl ? '#FFFFFF' : INK, ls: s * 0.4 })
        for (const sg of [-1, 1]) {
          const ex = sg * (tw / 2 + s * 3.9)
          const on = Math.sin(t * 8 + (sg > 0 ? Math.PI : 0)) > 0
          dot(c, ex, 0, s * 1.9, on ? (fl ? '#FFFFFF' : INK) : rgba(INK, 0.25))
          text(c, '!', ex, s * 0.15, { size: s * 2.8, weight: 900, fam: 'en', color: on ? (fl ? '#FF3B30' : yel) : rgba(yel, 0.6) })
        }
        c.restore()
      }
      // 警报灯
      c.save()
      c.translate(lx, ly)
      fillRR(c, -s * 4.2, s * 1.8, s * 8.4, s * 1.6, s * 0.4, '#2A2D33')
      const dome = c.createLinearGradient(-s * 3, 0, s * 3, 0)
      dome.addColorStop(0, '#B3121B')
      dome.addColorStop(0.45, '#FF5A4E')
      dome.addColorStop(1, '#8A0E15')
      c.fillStyle = dome
      c.beginPath()
      c.moveTo(-s * 3.2, s * 1.9)
      c.lineTo(-s * 3.2, -s * 0.6)
      c.arc(0, -s * 0.6, s * 3.2, Math.PI, 0)
      c.lineTo(s * 3.2, s * 1.9)
      c.closePath()
      c.fill()
      fillRR(c, -s * 2.2, -s * 2.6, s * 1.0, s * 3.4, s * 0.5, 'rgba(255,255,255,0.45)')
      c.restore()
      if (T > 0.35) glow(c, lx, ly - s * 0.6, s * 7, '#FF3B30', 0.35 + 0.25 * Math.sin(t * 8))
    }
  }),
  motion({
    id: 'cal-new-badge',
    name: 'NEW 上新徽章',
    cat: 'callout',
    sec: 4,
    build: 1.0,
    note: '一枚花边锯齿圆徽章转着弹出来、落定后慢慢自转，强调色渐变底，内圈一道虚线环；中间粗体「NEW」和小字「上新」保持正向不跟着转，每隔一会儿扫过一道高光，周围四颗十字星轮流闪烁。新品发布、新功能、新栏目、新系列首发',
    params: [P.text('text', '大字', 'NEW'), P.text('sub', '小字', '上新'), ...at(0.8, 0.22), P.accent('#FF2D55')],
    draw(m) {
      const { c, t, T } = m
      const acc = m.col('accent', '#FF2D55')
      const s = S(m)
      const R = s * 9
      const [p0x, p0y] = TP(m, 0.8, 0.22)
      const [cx, cy] = keepIn(m, p0x, p0y, R * 2.6, R * 2.6)
      const kp = m.k(0, 0.55, E.outBack)
      if (kp <= 0) return
      c.save()
      c.translate(cx, cy)
      c.save()
      c.rotate((1 - kp) * -1.6 + t * 0.25)
      c.scale(kp, kp)
      // 花边
      c.beginPath()
      const N = 22
      for (let i = 0; i <= N * 8; i++) {
        const a = (i / (N * 8)) * Math.PI * 2
        const r = R * (1 + 0.07 * Math.cos(a * N))
        if (i) c.lineTo(Math.cos(a) * r, Math.sin(a) * r)
        else c.moveTo(Math.cos(a) * r, Math.sin(a) * r)
      }
      c.closePath()
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.45)'
      c.shadowBlur = s * 2
      c.shadowOffsetY = s * 0.6
      c.fillStyle = lin(c, -R, -R, R, R, [mixColor(acc, '#FFFFFF', 0.25), shade(acc, -0.3)])
      c.fill()
      c.restore()
      c.setLineDash([s * 0.7, s * 0.55])
      c.strokeStyle = 'rgba(255,255,255,0.7)'
      c.lineWidth = Math.max(1.5, s * 0.3)
      c.beginPath()
      c.arc(0, 0, R * 0.8, 0, Math.PI * 2)
      c.stroke()
      c.setLineDash([])
      c.restore()
      c.scale(kp, kp)
      const big = m.s('text')
      const bw0 = measure(c, big, { size: R * 0.6, weight: 900, fam: 'en' })
      const bs = bw0 > R * 1.3 ? (R * 0.6 * R * 1.3) / bw0 : R * 0.6
      text(c, big, 0, -R * 0.08, { size: bs, weight: 900, fam: 'en', color: '#FFFFFF', shadow: 'rgba(0,0,0,0.3)', blur: s * 0.6 })
      text(c, m.s('sub'), 0, R * 0.42, { size: R * 0.26, weight: 900, fam: 'sans', color: rgba('#FFFFFF', 0.92), ls: s * 0.4, maxW: R * 1.2 })
      // 扫光
      const ks = ((T - 0.6) % 2.4) / 0.7
      if (T > 0.6 && ks < 1) {
        c.save()
        c.beginPath()
        c.arc(0, 0, R * 0.98, 0, Math.PI * 2)
        c.clip()
        c.rotate(-0.5)
        const sx = lerp(-R * 1.4, R * 1.4, ks)
        const g = c.createLinearGradient(sx - R * 0.3, 0, sx + R * 0.3, 0)
        g.addColorStop(0, 'rgba(255,255,255,0)')
        g.addColorStop(0.5, 'rgba(255,255,255,0.45)')
        g.addColorStop(1, 'rgba(255,255,255,0)')
        c.fillStyle = g
        c.fillRect(-R * 1.5, -R * 1.5, R * 3, R * 3)
        c.restore()
      }
      c.restore()
      // 十字星
      for (let i = 0; i < 4; i++) {
        const a = -Math.PI * 0.75 + i * Math.PI * 0.5 + 0.3
        const tw2 = Math.max(0, Math.sin(t * 3 + i * 1.6))
        if (T < 0.5 || tw2 <= 0.05) continue
        const px = cx + Math.cos(a) * R * 1.3
        const py = cy + Math.sin(a) * R * 1.3
        sparkle(c, px, py, s * 2.2 * tw2, '#FFFFFF')
      }
    }
  }),
  motion({
    id: 'cal-tooltip',
    name: '提示气泡 Tooltip',
    cat: 'callout',
    sec: 4.5,
    build: 1.2,
    note: '产品界面式的提示气泡：目标点先出现一个带脉冲的小圆点，白色圆角气泡从这个点「长」出来（从尖角处放大），左边强调色圆底图标，右边粗体标题 + 一行灰色说明；目标点太靠上时气泡自动翻到下方。讲解屏幕上的按钮 / 功能、标注产品部件、教程里的「这里可以设置」',
    params: [
      P.text('text', '标题', '长按这里'),
      P.text('sub', '说明', '可以直接调出隐藏菜单'),
      P.pick('ic', '图标', 'bulb', [
        ['bulb', '灯泡'],
        ['info-circle', '信息'],
        ['hand-finger', '手指'],
        ['star', '星标'],
        ['alert-circle', '注意']
      ]),
      ...at(0.62, 0.5),
      P.accent('#3B82F6')
    ],
    draw(m) {
      const { c, t } = m
      const acc = m.col('accent', '#3B82F6')
      const s = S(m)
      const [tx, ty] = TP(m, 0.62, 0.5)
      const kd = m.k(0, 0.3, E.outBack)
      if (kd <= 0) return
      pulse(c, tx, ty, s * 1.5, t, acc, Math.max(2, s * 0.35))
      dot(c, tx, ty, s * 1.3 * kd, '#FFFFFF')
      dot(c, tx, ty, s * 0.8 * kd, acc)
      const title = m.s('text')
      const sub = m.s('sub')
      const f1 = s * 3.5
      const f2 = s * 2.45
      const w1 = measure(c, title, { size: f1, weight: 900, fam: 'sans' })
      const w2 = measure(c, sub, { size: f2, weight: 600, fam: 'sans' })
      const W = Math.max(w1, w2) + s * 12
      const H = sub ? s * 11 : s * 7.6
      const below = ty < m.h * 0.3
      const gap = s * 3.6
      const z = zone(m)
      const bx = clamp(tx - W / 2, z.L, z.R - W)
      const by = below ? ty + gap : ty - gap - H
      const kb = m.k(0.2, 0.45, E.outBack)
      if (kb <= 0) return
      c.save()
      c.translate(tx, below ? ty + gap * 0.5 : ty - gap * 0.5)
      c.scale(kb, kb)
      c.translate(-tx, -(below ? ty + gap * 0.5 : ty - gap * 0.5))
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.4)'
      c.shadowBlur = s * 3
      c.shadowOffsetY = s * 0.8
      fillRR(c, bx, by, W, H, s * 2, '#FFFFFF')
      c.fillStyle = '#FFFFFF'
      c.beginPath()
      const ax = clamp(tx, bx + s * 3, bx + W - s * 3)
      if (below) {
        c.moveTo(ax - s * 1.6, by + 1)
        c.lineTo(ax, by - s * 1.8)
        c.lineTo(ax + s * 1.6, by + 1)
      } else {
        c.moveTo(ax - s * 1.6, by + H - 1)
        c.lineTo(ax, by + H + s * 1.8)
        c.lineTo(ax + s * 1.6, by + H - 1)
      }
      c.closePath()
      c.fill()
      c.restore()
      const icx = bx + s * 5
      const icy = by + H / 2
      dot(c, icx, icy, s * 2.8, rgba(acc, 0.14))
      icon(c, m.s('ic', 'bulb'), icx, icy, s * 3.2, acc, { lw: 2.2 })
      const kt = m.k(0.4, 0.4, E.out3)
      text(c, title, bx + s * 9, sub ? icy - s * 1.8 : icy, { size: f1, weight: 900, fam: 'sans', color: INK, align: 'left', a: kt })
      if (sub) text(c, sub, bx + s * 9, icy + s * 2.4, { size: f2, weight: 600, fam: 'sans', color: rgba(INK, 0.55), align: 'left', a: kt })
      c.restore()
    }
  }),
  motion({
    id: 'cal-hot-tag',
    name: '爆款 火焰标签',
    cat: 'callout',
    sec: 4,
    build: 1.0,
    note: '橙红渐变的胶囊标签弹出来，左边一团画出来的火焰在不停地跳动、内焰亮黄，右边粗体「爆款」和小号「HOT」；标签上方一直往上飘着几颗小火星，标签每隔一会儿被一道光扫过。热卖单品、爆款推荐、热门话题、热搜事件',
    params: [P.text('text', '文字', '爆款'), P.text('sub', '小字', 'HOT'), ...at(0.78, 0.2), P.accent('#FF4D00')],
    draw(m) {
      const { c, t, T } = m
      const acc = m.col('accent', '#FF4D00')
      const s = S(m)
      const label = m.s('text')
      const f1 = s * 4.6
      const w1 = measure(c, label, { size: f1, weight: 900, fam: 'sans' })
      const sub = m.s('sub')
      const w2 = sub ? measure(c, sub, { size: s * 2.0, weight: 900, fam: 'en' }) : 0
      const W = s * 7.4 + Math.max(w1, w2) + s * 3
      const H = s * 10.4
      const [p0x, p0y] = TP(m, 0.78, 0.2)
      const [cx, cy] = keepIn(m, p0x, p0y, W + s * 2, H + s * 10)
      const kp = m.k(0, 0.45, E.outBack)
      if (kp <= 0) return
      const x0 = cx - W / 2
      // 火星
      for (let i = 0; i < 7; i++) {
        const k = (t * 0.6 + hash(i, 2)) % 1
        const ex = x0 + s * 3.6 + (hash(i, 3) - 0.5) * s * 5 + Math.sin(t * 3 + i) * s * 0.8
        const ey = cy - H * 0.3 - k * s * 12
        dot(c, ex, ey, s * (0.35 + hash(i, 4) * 0.3) * (1 - k), rgba(i % 2 ? '#FFD166' : acc, (1 - k) * kp))
      }
      c.save()
      c.translate(cx, cy)
      c.rotate(-0.05)
      c.scale(kp, kp)
      c.translate(-cx, -cy)
      c.save()
      c.shadowColor = rgba(acc, 0.6)
      c.shadowBlur = s * 3
      fillRR(c, x0, cy - H / 2, W, H, H / 2, lin(c, x0, 0, x0 + W, 0, ['#FF8A00', acc, shade(acc, -0.3)]))
      c.restore()
      strokeRR(c, x0, cy - H / 2, W, H, H / 2, 'rgba(255,255,255,0.5)', Math.max(1.5, s * 0.25))
      // 火焰
      const fx = x0 + s * 4.2
      const fy = cy + s * 2.2
      const fl = (a: number, b: number): number => Math.sin(t * a + b)
      const flame = (sc: number, col: string): void => {
        c.fillStyle = col
        c.beginPath()
        c.moveTo(fx, fy)
        c.bezierCurveTo(fx - s * 3 * sc, fy - s * 0.4 * sc, fx - s * 2.2 * sc, fy - s * 4 * sc, fx + fl(9, 1) * s * 0.4 * sc, fy - s * (6.4 + fl(11, 0) * 0.6) * sc)
        c.bezierCurveTo(fx + s * 0.6 * sc, fy - s * 3.6 * sc, fx + s * 2.6 * sc, fy - s * 3.4 * sc, fx + s * 2.4 * sc, fy - s * 1.6 * sc)
        c.bezierCurveTo(fx + s * 2.2 * sc, fy - s * 0.4 * sc, fx + s * 1.2 * sc, fy, fx, fy)
        c.closePath()
        c.fill()
      }
      flame(1, '#FFF1C1')
      flame(0.92, '#FFD166')
      flame(0.55, '#FFFFFF')
      const tx0 = x0 + s * 7.6
      if (sub) {
        text(c, label, tx0, cy - s * 1.3, { size: f1, weight: 900, fam: 'sans', color: '#FFFFFF', align: 'left', shadow: 'rgba(0,0,0,0.3)', blur: s * 0.5 })
        text(c, sub, tx0 + s * 0.1, cy + s * 2.9, { size: s * 2.0, weight: 900, fam: 'en', ls: s * 0.5, color: 'rgba(255,255,255,0.8)', align: 'left' })
      } else text(c, label, tx0, cy, { size: f1, weight: 900, fam: 'sans', color: '#FFFFFF', align: 'left' })
      const ks = ((T - 0.5) % 2.2) / 0.6
      if (T > 0.5 && ks < 1) sheen(c, x0, cy - H / 2, W, H, ks, H / 2)
      c.restore()
    }
  }),
  motion({
    id: 'cal-number-pins',
    name: '编号多点标注',
    cat: 'callout',
    sec: 6,
    build: 2.2,
    note: '在画面上依次标出几个位置：每个位置先落下一枚强调色编号圆钉（①②③）并带一圈波纹，接着一根折线引线从圆钉拉出去，末端展开一块深色玻璃标签写着名称；几个点按顺序一个接一个出现。拆解设备 / 桌面好物、讲解画面里的几个要素、产品部件说明、构图分析',
    params: [P.text('list', '标注点（| 分隔，横,纵：名称）', '0.30,0.36：补光灯|0.62,0.30：领夹麦克风|0.48,0.62：手机支架'), P.accent('#22D3EE')],
    draw(m) {
      const { c, t } = m
      const acc = m.col('accent', '#22D3EE')
      const s = S(m)
      const pts = m
        .s('list')
        .split('|')
        .map((v) => v.trim())
        .filter(Boolean)
        .slice(0, 6)
        .map((v) => {
          const mm = v.match(/^\s*([\d.]+)\s*[,，]\s*([\d.]+)\s*[:：]?\s*(.*)$/)
          return mm ? { x: clamp(Number(mm[1]), 0.03, 0.97) * m.w, y: clamp(Number(mm[2]), 0.03, 0.97) * m.h, s: mm[3] } : null
        })
        .filter((v): v is { x: number; y: number; s: string } => !!v)
      const fsz = s * 2.8
      const z = zone(m)
      // 先排好每个标签的位置：左右按所在半边，上下优先朝上，和已有标签或圆钉重叠就换方向 / 再挪远一点
      const H0 = fsz * 1.9
      const boxes: Array<[number, number, number, number]> = pts.map((p) => [p.x - s * 3, p.y - s * 3, p.x + s * 3, p.y + s * 3])
      const lay = pts.map((p) => {
        const right = p.x < m.w * 0.5
        const lw = measure(c, p.s, { size: fsz, weight: 800, fam: 'sans' }) + s * 4
        const ex = p.x + (right ? 1 : -1) * s * 6
        const fx = right ? Math.min(ex + s * 6, z.R - lw) : Math.max(ex - s * 6, z.L + lw)
        const bx0 = right ? fx : fx - lw
        let pick = { up: true, ey: p.y - s * 6 }
        const cands = [-1, 1, -2, 2, -3, 3].map((d) => ({ up: d < 0, ey: p.y + d * s * 6 }))
        for (const cd of cands) {
          if (cd.ey - H0 / 2 < m.h * 0.05 || cd.ey + H0 / 2 > m.h * 0.95) continue
          const r: [number, number, number, number] = [bx0, cd.ey - H0 / 2, bx0 + lw, cd.ey + H0 / 2]
          const hit = boxes.some((b) => r[0] < b[2] && r[2] > b[0] && r[1] < b[3] && r[3] > b[1])
          if (!hit) {
            pick = cd
            break
          }
        }
        boxes.push([bx0, pick.ey - H0 / 2, bx0 + lw, pick.ey + H0 / 2])
        return { right, up: pick.up, ex, ey: pick.ey, lw, fx }
      })
      pts.forEach((p, i) => {
        const t0 = i * 0.45
        const kd = m.k(t0, 0.4, E.outBack)
        if (kd <= 0) return
        const R = s * 2.3
        if (kd >= 1) {
          const k = ((t - t0 - 0.4) * 0.8) % 1
          if (k > 0) {
            c.strokeStyle = rgba(acc, (1 - k) * 0.8)
            c.lineWidth = Math.max(1.5, s * 0.3)
            c.beginPath()
            c.arc(p.x, p.y, R * (1 + k * 1.2), 0, Math.PI * 2)
            c.stroke()
          }
        }
        // 引线 + 标签
        const { right, up, ex, ey, lw, fx } = lay[i]
        const kl = m.k(t0 + 0.25, 0.45, E.io2)
        if (kl > 0 && p.s) {
          c.save()
          c.shadowColor = HALO
          c.shadowBlur = s
          polyline(c, [[p.x + (right ? 1 : -1) * R * 0.7, p.y + (up ? -1 : 1) * R * 0.7], [ex, ey], [fx, ey]], kl, '#FFFFFF', Math.max(1.5, s * 0.35))
          c.restore()
        }
        const kt = m.k(t0 + 0.55, 0.4, E.out3)
        if (kt > 0 && p.s) {
          const bx = right ? fx : fx - lw * kt
          const H = fsz * 1.9
          glass(c, bx, ey - H / 2, lw * kt, H, H / 2, { a: 0.82 })
          c.save()
          c.beginPath()
          c.rect(bx, ey - H / 2, lw * kt, H)
          c.clip()
          text(c, p.s, right ? fx + s * 2 : fx - lw + s * 2, ey, { size: fsz, weight: 800, fam: 'sans', color: '#FFFFFF', align: 'left' })
          c.restore()
        }
        c.save()
        c.translate(p.x, p.y)
        c.scale(kd, kd)
        dot(c, 0, 0, R + s * 0.45, '#FFFFFF')
        dot(c, 0, 0, R, acc)
        text(c, String(i + 1), 0, s * 0.1, { size: R * 1.15, weight: 900, fam: 'num', color: INK })
        c.restore()
      })
    }
  }),
  motion({
    id: 'cal-exclaim',
    name: '大感叹号 注意',
    cat: 'callout',
    sec: 4,
    build: 1.2,
    note: '一个立体的大感叹号（正面亮红、侧面深红厚度）从上方砸下来，落地时压扁再弹回、之后一直轻轻上下弹；砸下的瞬间地面冲出两圈冲击波和一圈放射短线，旁边弹出白底胶囊「注意！」。提醒、警告、敲重点、反常识开头、「这里有坑」',
    params: [P.text('text', '文字', '注意！'), ...at(0.8, 0.3), P.accent('#FF3B30')],
    draw(m) {
      const { c, t, T } = m
      const red = m.col('accent', '#FF3B30')
      const s = S(m)
      const [p0x, p0y] = TP(m, 0.8, 0.3)
      const H = s * 16
      const [cx, cy] = keepIn(m, p0x, p0y, s * 26, H + s * 10)
      const tL = 0.35
      if (T <= 0) return
      const fall = clamp(T / tL)
      const after = T - tL
      const squash = after > 0 ? Math.exp(-after * 7) * Math.cos(after * 22) * 0.28 : 0
      const bob = after > 0.6 ? Math.sin((after - 0.6) * 3.2) * s * 0.7 : 0
      const gy = cy + H / 2
      const yOff = (1 - E.in2(fall)) * -m.h * 0.5 + bob
      // 冲击波
      if (after > 0 && after < 0.8) {
        const k = after / 0.8
        for (let i = 0; i < 2; i++) {
          const kk = clamp(k * 1.2 - i * 0.2)
          c.strokeStyle = rgba(red, (1 - kk) * 0.8)
          c.lineWidth = Math.max(2, s * 0.6 * (1 - kk))
          c.beginPath()
          c.ellipse(cx, gy, s * (4 + kk * 12), s * (1.2 + kk * 3.6), 0, 0, Math.PI * 2)
          c.stroke()
        }
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2
          const r0 = s * (6 + k * 6)
          c.strokeStyle = rgba('#FFFFFF', 1 - k)
          c.lineWidth = Math.max(2, s * 0.5)
          c.lineCap = 'round'
          c.beginPath()
          c.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * 0.9)
          c.lineTo(cx + Math.cos(a) * (r0 + s * 2.4), cy + Math.sin(a) * (r0 + s * 2.4) * 0.9)
          c.stroke()
        }
      }
      c.save()
      c.translate(cx, gy + yOff)
      c.scale(1 + squash, 1 - squash)
      const bw = s * 4.6
      const ext = s * 1.1
      const bar = (dx: number, dy: number, col: string | CanvasGradient): void => {
        c.fillStyle = col
        c.beginPath()
        c.moveTo(-bw / 2 + dx, -H + dy)
        c.lineTo(bw / 2 + dx, -H + dy)
        c.lineTo(bw * 0.3 + dx, -H * 0.3 + dy)
        c.lineTo(-bw * 0.3 + dx, -H * 0.3 + dy)
        c.closePath()
        c.fill()
        c.beginPath()
        c.arc(dx, -H + dy, bw / 2, Math.PI, 0)
        c.fill()
        c.beginPath()
        c.arc(dx, -H * 0.1 + dy, bw * 0.42, 0, Math.PI * 2)
        c.fill()
      }
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.45)'
      c.shadowBlur = s * 2
      bar(ext, ext * 0.6, shade(red, -0.45))
      c.restore()
      bar(0, 0, lin(c, -bw, 0, bw, 0, [mixColor(red, '#FFFFFF', 0.3), red, shade(red, -0.15)]))
      fillRR(c, -bw * 0.28, -H * 0.97, bw * 0.16, H * 0.45, bw * 0.08, 'rgba(255,255,255,0.4)')
      c.restore()
      const kp = m.k(tL + 0.1, 0.4, E.outBack)
      if (kp > 0 && m.s('text')) {
        c.save()
        const pw = measure(c, m.s('text'), { size: s * 3.6, weight: 900, fam: 'sans' }) + s * 3.2
        const onL = cx + s * 6.5 + pw > zone(m).R
        c.translate(cx + (onL ? -1 : 1) * s * 6.5, cy - H * 0.1)
        c.rotate((onL ? -0.08 : 0.08) + Math.sin(t * 2) * 0.02)
        c.scale(kp, kp)
        pill(c, m.s('text'), 0, 0, { size: s * 3.6, bg: '#FFFFFF', color: red, weight: 900, padX: s * 1.6, h: s * 6, stroke: red, align: onL ? 'right' : 'left' })
        c.restore()
      }
    }
  })
  // A-NEXT
]

const CALLOUT_B: MotionAssetDef[] = [
  motion({
    id: 'cal-question',
    name: '疑问三连 问号',
    cat: 'callout',
    sec: 4.5,
    build: 1.4,
    note: '三个大小不一的粗描边问号依次「噗噗噗」弹出来，各自歪着头左右摇摆、上下浮动；旁边一串由小到大的思考泡泡连到一朵白色云朵气泡，里面写着「为什么？」。抛出疑问、引出话题、「你有没有想过」、反常识提问、综艺懵圈',
    params: [P.text('text', '气泡文字', '为什么？'), ...at(0.72, 0.28), P.accent('#FFD60A')],
    draw(m) {
      const { c, t } = m
      const acc = m.col('accent', '#FFD60A')
      const s = S(m)
      const [p0x, p0y] = TP(m, 0.72, 0.28)
      const [cx, cy] = keepIn(m, p0x, p0y, s * 34, s * 26)
      const Q: Array<[number, number, number, string, number]> = [
        [-s * 7, s * 2, s * 9, acc, -0.25],
        [s * 1, -s * 2.5, s * 12, '#FFFFFF', 0.12],
        [s * 8.5, s * 3, s * 7.5, '#4CC9F0', 0.3]
      ]
      Q.forEach(([dx, dy, sz, col, r0], i) => {
        const k = m.k(i * 0.18, 0.4, E.outBack)
        if (k <= 0) return
        c.save()
        c.translate(cx + dx, cy + dy + Math.sin(t * 2.4 + i * 1.7) * s * 0.7)
        c.rotate(r0 + Math.sin(t * 2 + i) * 0.12)
        c.scale(k, k)
        text(c, '?', s * 0.5, s * 0.6, { size: sz, weight: 900, fam: 'sans', color: 'rgba(0,0,0,0.35)' })
        text(c, '?', 0, 0, { size: sz, weight: 900, fam: 'sans', color: col, stroke: INK, sw: sz * 0.07 })
        c.restore()
      })
      const label = m.s('text')
      if (!label) return
      const kb = m.k(0.6, 0.45, E.outBack)
      if (kb <= 0) return
      const fsz = s * 3.6
      const bw = measure(c, label, { size: fsz, weight: 900, fam: 'sans' }) + s * 6
      const bh = fsz * 2.2
      const left = cx > m.w * 0.5
      const [bx, by] = keepIn(m, cx + (left ? -1 : 1) * (s * 16 + bw / 2), cy - s * 9, bw + s * 4, bh + s * 2)
      // 思考泡泡
      for (let i = 0; i < 3; i++) {
        const q = (i + 1) / 4
        const kk = clamp(kb * 3 - i)
        dot(c, lerp(cx + (left ? -1 : 1) * s * 7, bx, q), lerp(cy - s * 4, by + bh * 0.3, q), s * (0.6 + i * 0.4) * kk, '#FFFFFF')
      }
      c.save()
      c.translate(bx, by)
      c.scale(kb, kb)
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.4)'
      c.shadowBlur = s * 2
      c.fillStyle = '#FFFFFF'
      c.beginPath()
      const n = 9
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2
        c.moveTo(Math.cos(a) * bw * 0.42 + bh * 0.32, Math.sin(a) * bh * 0.36)
        c.arc(Math.cos(a) * bw * 0.42, Math.sin(a) * bh * 0.36, bh * 0.32, 0, Math.PI * 2)
      }
      c.fill()
      fillRR(c, -bw * 0.45, -bh * 0.36, bw * 0.9, bh * 0.72, bh * 0.3, '#FFFFFF')
      c.restore()
      text(c, label, 0, s * 0.15, { size: fsz, weight: 900, fam: 'sans', color: INK })
      c.restore()
    }
  }),
  motion({
    id: 'cal-magnifier',
    name: '放大镜 找细节',
    cat: 'callout',
    sec: 5,
    build: 1.6,
    note: '一把金属框放大镜从画面右下角沿弧线滑过来，在目标点附近减速、晃一下停住，镜片是带反光的玻璃（中间淡淡的十字准星），停稳后镜框外圈亮起一圈强调色，镜柄旁弹出标签「看细节」。找不同、讲细节、产品做工特写、证据 / 线索、「仔细看这里」',
    params: [P.text('text', '标签', '看细节'), ...at(0.55, 0.42), P.num('lens', '镜片大小', 9, 4, 20, 0.5), P.accent('#FFD60A')],
    draw(m) {
      const { c, t, T } = m
      const acc = m.col('accent', '#FFD60A')
      const s = S(m)
      const [tx, ty] = TP(m, 0.55, 0.42)
      const R = s * m.n('lens', 9)
      const tA = 1.0
      const kk = clamp(T / tA)
      if (kk <= 0) return
      const e = E.out3(kk)
      const sx = m.w * 1.05
      const sy = m.h * 1.0
      const mx = lerp(sx, tx, 0.5) + s * 6
      const my = lerp(sy, ty, 0.5) + s * 14
      const a1 = 1 - e
      let lx = a1 * a1 * sx + 2 * a1 * e * mx + e * e * tx
      let ly = a1 * a1 * sy + 2 * a1 * e * my + e * e * ty
      if (T > tA) {
        const d = T - tA
        lx += Math.sin(d * 14) * Math.exp(-d * 6) * s * 1.2
        ly += Math.sin(t * 1.4) * s * 0.4
      }
      const ang = 0.75
      // 柄
      c.save()
      c.translate(lx, ly)
      c.rotate(ang)
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.5)'
      c.shadowBlur = s * 2
      fillRR(c, R * 0.98, -R * 0.13, R * 0.35, R * 0.26, R * 0.05, lin(c, 0, -R * 0.13, 0, R * 0.13, ['#D9DEE5', '#7C8592']))
      fillRR(c, R * 1.3, -R * 0.17, R * 1.25, R * 0.34, R * 0.17, lin(c, 0, -R * 0.17, 0, R * 0.17, ['#3B3F48', '#121418', '#2A2E36']))
      c.restore()
      c.restore()
      // 镜片
      c.save()
      c.beginPath()
      c.arc(lx, ly, R, 0, Math.PI * 2)
      c.clip()
      c.fillStyle = 'rgba(200,225,255,0.12)'
      c.fillRect(lx - R, ly - R, R * 2, R * 2)
      const g = c.createRadialGradient(lx - R * 0.35, ly - R * 0.4, 0, lx - R * 0.35, ly - R * 0.4, R * 1.1)
      g.addColorStop(0, 'rgba(255,255,255,0.35)')
      g.addColorStop(0.4, 'rgba(255,255,255,0.06)')
      g.addColorStop(1, 'rgba(255,255,255,0)')
      c.fillStyle = g
      c.fillRect(lx - R, ly - R, R * 2, R * 2)
      c.strokeStyle = 'rgba(255,255,255,0.35)'
      c.lineWidth = Math.max(1, s * 0.15)
      c.beginPath()
      c.moveTo(lx - R * 0.3, ly)
      c.lineTo(lx + R * 0.3, ly)
      c.moveTo(lx, ly - R * 0.3)
      c.lineTo(lx, ly + R * 0.3)
      c.stroke()
      c.restore()
      // 镜框
      c.strokeStyle = lin(c, lx - R, ly - R, lx + R, ly + R, ['#F1F3F6', '#8D96A3', '#E3E7EC'])
      c.lineWidth = R * 0.16
      c.beginPath()
      c.arc(lx, ly, R, 0, Math.PI * 2)
      c.stroke()
      const kr = m.k(tA, 0.4, E.out3)
      if (kr > 0) {
        c.strokeStyle = rgba(acc, 0.9 * kr)
        c.lineWidth = Math.max(2, s * 0.4)
        c.beginPath()
        c.arc(lx, ly, R * 1.12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * kr)
        c.stroke()
      }
      const kt = m.k(tA + 0.2, 0.4, E.outBack)
      if (kt > 0 && m.s('text')) {
        const hx = lx + Math.cos(ang) * R * 1.6
        const hy = ly + Math.sin(ang) * R * 1.6
        const left = hx > zone(m).R - s * 16
        c.save()
        c.translate(hx + (left ? -1 : 1) * s * 2.5, hy + s * 2.5)
        c.scale(kt, kt)
        pill(c, m.s('text'), 0, 0, { size: s * 3.0, bg: acc, color: INK, weight: 900, padX: s * 1.3, h: s * 5, stroke: '#FFFFFF', align: left ? 'right' : 'left' })
        c.restore()
      }
    }
  }),
  motion({
    id: 'cal-focus-frame',
    name: '对焦框 锁定目标',
    cat: 'callout',
    sec: 4.5,
    build: 1.3,
    note: '相机对焦框效果：四个白色直角括号从很大的范围向目标收拢，先冲过头一点再弹回贴合，中心一个小十字；锁定瞬间括号变成强调绿色并闪两下，左上角出现「AF」小字，框下方弹出标签「就是它」。锁定画面里的人或物、产品特写、「注意这个人」、侦探 / 找线索感',
    params: [P.text('text', '标签', '就是它'), ...at(0.5, 0.42), P.num('fw', '框宽度', 22, 8, 60, 0.5), P.num('fr', '框高宽比', 0.75, 0.3, 1.6, 0.01), P.accent('#34D399')],
    draw(m) {
      const { c, T } = m
      const acc = m.col('accent', '#34D399')
      const s = S(m)
      const [tx, ty] = TP(m, 0.5, 0.42)
      const W = s * m.n('fw', 22)
      const H = W * m.n('fr', 0.75)
      const k = m.k(0, 0.7, E.outBack)
      if (T <= 0) return
      const sc = lerp(2.3, 1, k)
      const locked = T > 0.7
      const blink = locked && T < 1.1 ? (Math.floor((T - 0.7) * 10) % 2 ? 0.35 : 1) : 1
      const col = locked ? acc : '#FFFFFF'
      const hw = (W / 2) * sc
      const hh = (H / 2) * sc
      const L = Math.min(W, H) * 0.24
      c.save()
      c.globalAlpha *= clamp(T / 0.2) * blink
      c.shadowColor = HALO
      c.shadowBlur = s
      c.strokeStyle = col
      c.lineWidth = Math.max(2.5, s * 0.55)
      c.lineCap = 'square'
      for (const [sx, sy] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1]
      ]) {
        const cx = tx + sx * hw
        const cy = ty + sy * hh
        c.beginPath()
        c.moveTo(cx, cy - sy * L)
        c.lineTo(cx, cy)
        c.lineTo(cx - sx * L, cy)
        c.stroke()
      }
      c.lineWidth = Math.max(1.5, s * 0.3)
      c.beginPath()
      c.moveTo(tx - s * 1.4, ty)
      c.lineTo(tx + s * 1.4, ty)
      c.moveTo(tx, ty - s * 1.4)
      c.lineTo(tx, ty + s * 1.4)
      c.stroke()
      c.restore()
      if (locked) {
        text(c, 'AF', tx - hw + s * 0.6, ty - hh - s * 1.8, { size: s * 2.2, weight: 900, fam: 'en', color: acc, align: 'left', shadow: HALO, blur: s })
        dot(c, tx - hw + s * 5.4, ty - hh - s * 1.8, s * 0.6, acc)
        const kt = m.k(0.85, 0.4, E.outBack)
        if (kt > 0 && m.s('text')) {
          c.save()
          c.translate(tx, ty + hh + s * 4)
          c.scale(kt, kt)
          pill(c, m.s('text'), 0, 0, { size: s * 3.0, bg: acc, color: onColor(acc), weight: 900, padX: s * 1.4, h: s * 5, align: 'center' })
          c.restore()
        }
      }
    }
  }),
  motion({
    id: 'cal-sticky-note',
    name: '便利贴备注',
    cat: 'callout',
    sec: 5,
    build: 1.2,
    note: '一张方形便利贴「啪」地贴到画面角落（从大到小落下、带一点旋转），顶部一条半透明的和纸胶带，右下角微微卷起有阴影；上面是手写体的备注，自动折行，末尾一个手画的小箭头或下划线。补充说明、温馨提示、个人小记、「PS：…」、待办提醒',
    params: [P.text('text', '内容', 'PS：评论区置顶有\n完整清单哦～'), ...at(0.2, 0.26), P.accent('#FFE66D')],
    draw(m) {
      const { c } = m
      const paperC = m.col('accent', '#FFE66D')
      const s = S(m)
      const N = s * 25
      const [p0x, p0y] = TP(m, 0.2, 0.26)
      const [cx, cy] = keepIn(m, p0x, p0y, N * 1.15, N * 1.2)
      const k = m.k(0, 0.38, E.out3)
      if (k <= 0) return
      const sc = lerp(1.5, 1, k)
      const bump = m.T > 0.38 && m.T < 0.6 ? Math.sin(((m.T - 0.38) / 0.22) * Math.PI) * 0.03 : 0
      c.save()
      c.globalAlpha *= clamp(k * 2)
      c.translate(cx, cy)
      c.rotate(-0.06 + (1 - k) * -0.25)
      c.scale(sc - bump, sc - bump)
      // 阴影 + 纸
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.4)'
      c.shadowBlur = s * 2.4 * (2 - k)
      c.shadowOffsetY = s * 0.8
      c.fillStyle = lin(c, 0, -N / 2, 0, N / 2, [mixColor(paperC, '#FFFFFF', 0.2), paperC, shade(paperC, -0.06)])
      c.beginPath()
      c.moveTo(-N / 2, -N / 2)
      c.lineTo(N / 2, -N / 2)
      c.lineTo(N / 2, N / 2 - N * 0.12)
      c.quadraticCurveTo(N / 2 - N * 0.02, N / 2 - N * 0.02, N / 2 - N * 0.14, N / 2)
      c.lineTo(-N / 2, N / 2)
      c.closePath()
      c.fill()
      c.restore()
      // 卷角
      c.fillStyle = shade(paperC, -0.18)
      c.beginPath()
      c.moveTo(N / 2, N / 2 - N * 0.12)
      c.quadraticCurveTo(N / 2 - N * 0.1, N / 2 - N * 0.1, N / 2 - N * 0.14, N / 2)
      c.quadraticCurveTo(N / 2 - N * 0.04, N / 2 - N * 0.05, N / 2, N / 2 - N * 0.12)
      c.fill()
      // 胶带
      c.save()
      c.rotate(0.04)
      fillRR(c, -N * 0.22, -N / 2 - s * 1.6, N * 0.44, s * 3.4, s * 0.2, 'rgba(255,255,255,0.55)')
      c.fillStyle = 'rgba(255,255,255,0.25)'
      for (let i = 0; i < 6; i++) c.fillRect(-N * 0.22 + i * N * 0.08, -N / 2 - s * 1.6, N * 0.03, s * 3.4)
      c.restore()
      // 文字
      const kt = m.k(0.35, 0.8, E.lin)
      const fsz = s * 3.3
      const h = para(c, m.s('text'), -N / 2 + s * 2.4, -N / 2 + s * 5.2, { size: fsz, weight: 700, fam: 'hand', maxW: N - s * 4.8, lh: 1.5, lines: 4, color: '#2B2B2B', align: 'left', reveal: kt })
      const ku = m.k(1.1, 0.4, E.out3)
      if (ku > 0) {
        const uy = -N / 2 + s * 5.2 + h - fsz * 0.2
        polyline(c, [[-N / 2 + s * 2.4, uy], [-N / 2 + N * 0.35, uy - s * 0.4], [-N / 2 + N * 0.62, uy + s * 0.2]], ku, rgba('#E63946', 0.85), Math.max(2, s * 0.4), true)
      }
      c.restore()
    }
  }),
  motion({
    id: 'cal-shout',
    name: '重要的事说三遍',
    cat: 'callout',
    sec: 4.5,
    build: 2.0,
    note: '漫画式的爆炸喊话气泡：白底粗黑描边的锯齿气泡，里面粗体大字在微微颤抖；气泡每「喊」一次就猛地放大一下、四周甩出一圈速度短线，右上角的红色计数章从 ×1 跳到 ×2 再到 ×3。强调重点、综艺式重复、「重要的事情说三遍」、口头禅梗',
    params: [P.text('text', '文字', '重要的事说三遍'), P.num('times', '喊几次', 3, 1, 5, 1, '次'), ...at(0.3, 0.24), P.accent('#E63946')],
    draw(m) {
      const { c, T, t } = m
      const red = m.col('accent', '#E63946')
      const s = S(m)
      const label = m.s('text')
      const fsz = s * 4.2
      const tw = measure(c, label, { size: fsz, weight: 900, fam: 'sans' })
      const BW = tw / 2 + s * 5
      const BH = fsz * 1.5
      const [p0x, p0y] = TP(m, 0.3, 0.24)
      const [cx, cy] = keepIn(m, p0x, p0y, BW * 2.4, BH * 2.8)
      const n = Math.round(clamp(m.n('times', 3), 1, 5))
      const per = 0.42
      const since = (i: number): number => T - 0.1 - i * per
      let cnt = 0
      let punch = 0
      for (let i = 0; i < n; i++) {
        const d = since(i)
        if (d >= 0) {
          cnt = i + 1
          punch = Math.max(punch, Math.exp(-d * 9) * (d < 0.5 ? 1 : 0))
        }
      }
      if (cnt === 0) return
      const sc = 1 + punch * 0.16
      c.save()
      c.translate(cx, cy)
      // 速度线
      if (punch > 0.05) {
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2 + hash(i, cnt) * 0.3
          const r0 = BW * 1.15 + (1 - punch) * s * 4
          c.strokeStyle = rgba(INK, punch)
          c.lineWidth = Math.max(2, s * 0.55)
          c.lineCap = 'round'
          c.beginPath()
          c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0 * (BH / BW) * 1.6)
          c.lineTo(Math.cos(a) * (r0 + s * 3), Math.sin(a) * (r0 + s * 3) * (BH / BW) * 1.6)
          c.stroke()
        }
      }
      c.scale(sc, sc)
      c.beginPath()
      const N = 26
      for (let i = 0; i < N; i++) {
        const a = (i / N) * Math.PI * 2
        const r = i % 2 ? 1.0 : 1.16 + hash(i, 4) * 0.1
        const px = Math.cos(a) * BW * r
        const py = Math.sin(a) * BH * r
        if (i) c.lineTo(px, py)
        else c.moveTo(px, py)
      }
      c.closePath()
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.4)'
      c.shadowBlur = s * 2
      c.fillStyle = '#FFFFFF'
      c.fill()
      c.restore()
      c.strokeStyle = INK
      c.lineWidth = Math.max(2.5, s * 0.6)
      c.lineJoin = 'round'
      c.stroke()
      const jx = Math.sin(t * 40) * s * 0.18
      const jy = Math.cos(t * 37) * s * 0.18
      text(c, label, jx, jy + s * 0.2, { size: fsz, weight: 900, fam: 'sans', color: INK })
      // 计数章
      c.save()
      c.translate(BW * 1.02, -BH * 1.05)
      c.rotate(0.2)
      c.scale(1 + punch * 0.4, 1 + punch * 0.4)
      dot(c, 0, 0, s * 4.2, red)
      c.strokeStyle = '#FFFFFF'
      c.lineWidth = Math.max(1.5, s * 0.4)
      c.beginPath()
      c.arc(0, 0, s * 3.5, 0, Math.PI * 2)
      c.stroke()
      text(c, `×${cnt}`, 0, s * 0.15, { size: s * 3.4, weight: 900, fam: 'num', color: '#FFFFFF' })
      c.restore()
      c.restore()
    }
  }),
  motion({
    id: 'cal-forbid',
    name: '禁止 别这样做',
    cat: 'callout',
    sec: 4.5,
    build: 1.4,
    note: '标准的红色禁止标志：白底圆牌上先出现一个图标（手机 / 咖啡 / 熬夜 / 花钱 / 外卖……可选），然后红色粗圆环一笔画满、斜杠「唰」地划过图标，画完整个标志「咣」地抖一下；下面弹出红色胶囊「别这样做」。避坑、坏习惯、错误示范、禁忌事项、「千万不要」',
    params: [
      P.text('text', '标签', '别这样做'),
      P.pick('ic', '图标', 'device-mobile', [
        ['device-mobile', '手机'],
        ['coffee', '咖啡'],
        ['moon', '熬夜'],
        ['cash', '花钱'],
        ['pizza', '外卖'],
        ['shopping-cart', '购物'],
        ['car', '开车'],
        ['hand-stop', '手']
      ]),
      ...at(0.78, 0.3),
      P.accent('#E11D2E')
    ],
    draw(m) {
      const { c, T } = m
      const red = m.col('accent', '#E11D2E')
      const s = S(m)
      const R = s * 9
      const [p0x, p0y] = TP(m, 0.78, 0.3)
      const [cx, cy] = keepIn(m, p0x, p0y, R * 2.4, R * 3.2)
      const kp = m.k(0, 0.35, E.outBack)
      if (kp <= 0) return
      const done = 0.95
      const sh = T > done && T < done + 0.35 ? Math.sin((T - done) * 60) * Math.exp(-(T - done) * 10) * s * 0.9 : 0
      c.save()
      c.translate(cx + sh, cy)
      c.scale(kp, kp)
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.45)'
      c.shadowBlur = s * 2.4
      dot(c, 0, 0, R * 1.08, '#FFFFFF')
      c.restore()
      icon(c, m.s('ic', 'device-mobile'), 0, 0, R * 1.05, INK, { lw: 2.4 })
      const kr = m.k(0.25, 0.45, E.io2)
      const lw = R * 0.2
      if (kr > 0) {
        c.strokeStyle = red
        c.lineWidth = lw
        c.lineCap = 'butt'
        c.beginPath()
        c.arc(0, 0, R * 0.92, -Math.PI * 0.75, -Math.PI * 0.75 + Math.PI * 2 * kr)
        c.stroke()
      }
      const ks = m.k(0.7, 0.25, E.in2)
      if (ks > 0) {
        const a = -Math.PI * 0.75
        const x0 = Math.cos(a) * R * 0.86
        const y0 = Math.sin(a) * R * 0.86
        c.strokeStyle = red
        c.lineWidth = lw
        c.beginPath()
        c.moveTo(x0, y0)
        c.lineTo(lerp(x0, -x0, ks), lerp(y0, -y0, ks))
        c.stroke()
      }
      c.restore()
      const kt = m.k(1.0, 0.4, E.outBack)
      if (kt > 0 && m.s('text')) {
        c.save()
        c.translate(cx, cy + R * 1.5)
        c.scale(kt, kt)
        pill(c, m.s('text'), 0, 0, { size: s * 3.2, bg: red, color: '#FFFFFF', weight: 900, padX: s * 1.5, h: s * 5.4, align: 'center', stroke: '#FFFFFF' })
        c.restore()
      }
    }
  }),
  motion({
    id: 'cal-right-wrong',
    name: '对 / 错 大判定',
    cat: 'callout',
    sec: 4,
    build: 1.2,
    note: '一枚立体圆章弹出来：「对」是绿色渐变圆 + 白色粗对勾一笔勾出来、周围炸开几颗小星星；「错」是红色渐变圆 + 白色叉两笔划出、整个章左右摇头抖动；章下面挂一条同色胶囊「正确做法」/「错误示范」。正误对比、辟谣、做法示范、选择题揭晓',
    params: [
      P.pick('ok', '判定', 'yes', [
        ['yes', '对 ✓'],
        ['no', '错 ✗']
      ]),
      P.text('text', '标签', ''),
      ...at(0.8, 0.28)
    ],
    draw(m) {
      const { c, T } = m
      const yes = m.s('ok', 'yes') !== 'no'
      const col = yes ? '#16C47F' : '#F43F5E'
      const s = S(m)
      const R = s * 8
      const [p0x, p0y] = TP(m, 0.8, 0.28)
      const [cx, cy] = keepIn(m, p0x, p0y, R * 2.6, R * 3.4)
      const kp = m.k(0, 0.4, E.outBack)
      if (kp <= 0) return
      const sh = !yes && T > 0.9 && T < 1.5 ? Math.sin((T - 0.9) * 28) * Math.exp(-(T - 0.9) * 5) * 0.22 : 0
      c.save()
      c.translate(cx, cy)
      c.rotate(sh)
      c.scale(kp, kp)
      c.save()
      c.shadowColor = rgba(col, 0.6)
      c.shadowBlur = s * 3
      dot(c, 0, 0, R, lin(c, 0, -R, 0, R, [mixColor(col, '#FFFFFF', 0.3), shade(col, -0.25)]))
      c.restore()
      c.strokeStyle = 'rgba(255,255,255,0.6)'
      c.lineWidth = Math.max(1.5, s * 0.35)
      c.beginPath()
      c.arc(0, 0, R * 0.84, 0, Math.PI * 2)
      c.stroke()
      fillRR(c, -R * 0.55, -R * 0.78, R * 1.1, R * 0.32, R * 0.16, 'rgba(255,255,255,0.18)')
      const lw = R * 0.2
      if (yes) {
        const k = m.k(0.3, 0.45, E.io2)
        if (k > 0) polyline(c, [[-R * 0.42, R * 0.02], [-R * 0.12, R * 0.32], [R * 0.46, -R * 0.32]], k, '#FFFFFF', lw, true)
      } else {
        const k1 = m.k(0.3, 0.25, E.io2)
        const k2 = m.k(0.55, 0.25, E.io2)
        if (k1 > 0) polyline(c, [[-R * 0.36, -R * 0.36], [R * 0.36, R * 0.36]], k1, '#FFFFFF', lw, true)
        if (k2 > 0) polyline(c, [[R * 0.36, -R * 0.36], [-R * 0.36, R * 0.36]], k2, '#FFFFFF', lw, true)
      }
      c.restore()
      if (yes) {
        const kb = m.k(0.75, 0.7, E.out3)
        if (kb > 0 && kb < 1) {
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2 + 0.2
            const d = R * (1.1 + kb * 0.8)
            sparkle(c, cx + Math.cos(a) * d, cy + Math.sin(a) * d, s * 1.4 * (1 - kb), i % 2 ? '#FFFFFF' : '#FFE14D')
          }
        }
      }
      const label = m.s('text') || (yes ? '正确做法' : '错误示范')
      const kt = m.k(0.6, 0.4, E.outBack)
      if (kt > 0) {
        c.save()
        c.translate(cx, cy + R * 1.45)
        c.scale(kt, kt)
        pill(c, label, 0, 0, { size: s * 3.0, bg: col, color: '#FFFFFF', weight: 900, padX: s * 1.5, h: s * 5.2, align: 'center', stroke: '#FFFFFF' })
        c.restore()
      }
    }
  }),
  motion({
    id: 'cal-countdown',
    name: '倒计时角标',
    cat: 'callout',
    sec: 6,
    build: 0.6,
    note: '角落里的圆形倒计时：深色玻璃圆底，外圈强调色进度环随时间一点点减少，中间大号数字每过一秒「咔」地换下一个并轻轻放大；最后三秒变成红色、整枚一跳一跳；归零时换成结束文字（如「开始！」）并弹一下。限时挑战、抢答、倒数揭晓、「给你 10 秒想一想」',
    params: [P.num('count', '倒数秒数', 5, 1, 60, 1, '秒'), P.text('text', '标题', '思考时间'), P.text('end', '归零文字', '揭晓！'), ...at(0.88, 0.18), P.accent('#38BDF8')],
    draw(m) {
      const { c, T } = m
      const acc = m.col('accent', '#38BDF8')
      const s = S(m)
      const R = s * 7
      const [p0x, p0y] = TP(m, 0.88, 0.18)
      const [cx, cy] = keepIn(m, p0x, p0y, R * 2.4, R * 3.2)
      const kp = m.k(0, 0.4, E.outBack)
      if (kp <= 0) return
      const N = Math.round(clamp(m.n('count', 5), 1, 60))
      const t0 = 0.4
      const el = Math.max(0, T - t0)
      const left = Math.max(0, N - el)
      const sec = Math.ceil(left)
      const fr = el - Math.floor(el)
      const fin = left <= 0
      const hot = !fin && sec <= 3
      const col = hot || fin ? '#F43F5E' : acc
      const beat = fin ? Math.exp(-(el - N) * 6) : Math.exp(-fr * 8)
      c.save()
      c.translate(cx, cy)
      c.scale(kp * (1 + (hot ? 0.08 : 0.03) * beat), kp * (1 + (hot ? 0.08 : 0.03) * beat))
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.5)'
      c.shadowBlur = s * 2
      dot(c, 0, 0, R, 'rgba(14,16,22,0.88)')
      c.restore()
      c.strokeStyle = rgba('#FFFFFF', 0.12)
      c.lineWidth = R * 0.14
      c.beginPath()
      c.arc(0, 0, R * 0.84, 0, Math.PI * 2)
      c.stroke()
      if (!fin) {
        c.strokeStyle = col
        c.lineCap = 'round'
        c.beginPath()
        c.arc(0, 0, R * 0.84, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (left / N))
        c.stroke()
        c.lineCap = 'butt'
        text(c, String(sec), 0, R * 0.05, { size: R * (0.95 + beat * 0.12), weight: 900, fam: 'num', color: '#FFFFFF' })
      } else {
        dot(c, 0, 0, R * 0.84, col)
        text(c, m.s('end'), 0, R * 0.04, { size: R * 0.42, weight: 900, fam: 'sans', color: '#FFFFFF', maxW: R * 1.5 })
      }
      c.restore()
      if (m.s('text')) {
        const kt = m.k(0.2, 0.4, E.out3)
        text(c, m.s('text'), cx, cy + R * 1.45, { size: s * 3.0, weight: 800, fam: 'sans', color: '#FFFFFF', a: kt, shadow: HALO, blur: s })
      }
    }
  }),
  motion({
    id: 'cal-hand-point',
    name: '手指戳一戳',
    cat: 'callout',
    sec: 4.5,
    build: 1.0,
    note: '一只白色描边的手指图标从画面外滑进来，指尖自动朝向目标点，然后一下一下地往前「戳」，每戳一次目标点冒出一圈强调色涟漪；手指后面跟一个小标签「就是这个」。指出画面里的按钮 / 商品 / 人物，教程里的「点这里」，带货口播「看这款」',
    params: [P.text('text', '标签', '就是这个'), ...at(0.58, 0.44), P.pick('from', '手从哪边来', 'auto', [
      ['auto', '自动'],
      ['br', '右下'],
      ['bl', '左下'],
      ['r', '右侧'],
      ['l', '左侧']
    ]), P.accent('#FFD60A')],
    draw(m) {
      const { c, T } = m
      const acc = m.col('accent', '#FFD60A')
      const s = S(m)
      const [tx, ty] = TP(m, 0.58, 0.44)
      const f0 = m.s('from', 'auto')
      const from = f0 === 'auto' ? (tx > m.w * 0.5 ? 'bl' : 'br') : f0
      const dirs: Record<string, [number, number]> = { br: [0.7, 0.7], bl: [-0.7, 0.7], r: [1, 0.15], l: [-1, 0.15] }
      const [dx, dy] = dirs[from] ?? dirs.br
      const len = Math.hypot(dx, dy)
      const ux = dx / len
      const uy = dy / len
      const ki = m.k(0, 0.5, E.out3)
      if (ki <= 0) return
      const per = 0.55
      const ph = T > 0.5 ? ((T - 0.5) % per) / per : 0
      const poke = T > 0.5 ? (ph < 0.35 ? E.out2(ph / 0.35) : 1 - E.io2((ph - 0.35) / 0.65)) : 0
      const dist = s * (4.5 - poke * 2.4) + (1 - ki) * m.w * 0.6
      const hx = tx + ux * dist
      const hy = ty + uy * dist
      // 涟漪
      if (T > 0.5) {
        const n = Math.floor((T - 0.5) / per)
        const since = T - 0.5 - n * per - per * 0.35
        if (since > 0) {
          const k = clamp(since / 0.5)
          c.strokeStyle = rgba(acc, (1 - k) * 0.9)
          c.lineWidth = Math.max(2, s * 0.5)
          c.beginPath()
          c.arc(tx, ty, s * (1 + k * 4), 0, Math.PI * 2)
          c.stroke()
        }
      }
      // 手：hand-finger 图标默认指尖朝上，转到朝向目标
      const ang = Math.atan2(-uy, -ux) + Math.PI / 2
      const HS = s * 11
      c.save()
      c.translate(hx, hy)
      c.rotate(ang)
      c.translate(0, HS * 0.5)
      drawHand(c, HS, acc)
      c.restore()
      const kt = m.k(0.6, 0.4, E.outBack)
      if (kt > 0 && m.s('text')) {
        const lx = tx + ux * s * 16
        const ly = ty + uy * s * 16
        const pw = measure(c, m.s('text'), { size: s * 3.0, weight: 900, fam: 'sans' }) + s * 3
        const [px, py] = keepIn(m, lx + (ux > 0 ? s * 3 + pw / 2 : -(s * 3 + pw / 2)), ly, pw, s * 5)
        c.save()
        c.translate(px, py)
        c.scale(kt, kt)
        pill(c, m.s('text'), 0, 0, { size: s * 3.0, bg: acc, color: INK, weight: 900, padX: s * 1.5, h: s * 5, align: 'center', stroke: '#FFFFFF' })
        c.restore()
      }
    }
  }),
  motion({
    id: 'cal-brace-note',
    name: '大括号批注',
    cat: 'callout',
    sec: 5,
    build: 1.6,
    note: '在画面一侧画出一个竖向的大花括号（像在书页边上批注），从中间尖角向上下两头展开描出来，把一段区域「括」起来；括号尖角那边依次浮现一个强调色小标题和两行说明文字。总结几条要点、标注一段范围（如「这三步都是准备工作」）、对屏幕上的列表做归纳',
    params: [P.text('text', '标题', '准备阶段'), P.text('sub', '说明', '这三步都不能省\n大概需要 10 分钟'), ...at(0.62, 0.42), P.num('bh', '括号高度', 30, 10, 70, 0.5), P.pick('open', '批注在', 'auto', [
      ['auto', '自动'],
      ['l', '右边'],
      ['r', '左边']
    ]), P.accent('#FFD60A')],
    draw(m) {
      const { c } = m
      const acc = m.col('accent', '#FFD60A')
      const s = S(m)
      const [bx, by] = TP(m, 0.62, 0.42)
      const H = s * m.n('bh', 30)
      const o0 = m.s('open', 'auto')
      const nw = Math.max(measure(c, m.s('text'), { size: s * 4, weight: 900, fam: 'sans' }), ...m.s('sub').split('\n').map((l) => measure(c, l, { size: s * 2.7, weight: 700, fam: 'sans' })))
      const dir = o0 === 'r' ? -1 : o0 === 'l' ? 1 : bx + s * 5 + nw > zone(m).R ? -1 : 1
      const D = s * 2.6 * dir
      const kb = m.k(0, 0.7, E.io2)
      if (kb <= 0) return
      // 花括号：从中间尖角出发，上下两半
      const half = (sg: number): Array<[number, number]> => {
        const pts: Array<[number, number]> = []
        const r = Math.min(H * 0.1, Math.abs(D) * 1.6)
        const mid = bx + D * 0.5
        const quad = (x0: number, y0: number, qx: number, qy: number, x1: number, y1: number): void => {
          for (let i = 0; i <= 8; i++) {
            const q = i / 8
            const a = 1 - q
            pts.push([a * a * x0 + 2 * a * q * qx + q * q * x1, a * a * y0 + 2 * a * q * qy + q * q * y1])
          }
        }
        quad(bx + D, by, mid, by, mid, by + sg * r)
        pts.push([mid, by + sg * (H / 2 - r)])
        quad(mid, by + sg * (H / 2 - r), mid, by + sg * (H / 2), bx, by + sg * (H / 2))
        return pts
      }
      c.save()
      c.shadowColor = HALO
      c.shadowBlur = s
      polyline(c, half(-1), kb, '#FFFFFF', Math.max(2.5, s * 0.6), true)
      polyline(c, half(1), kb, '#FFFFFF', Math.max(2.5, s * 0.6), true)
      c.restore()
      const nx = bx + D + dir * s * 2.4
      const kt = m.k(0.6, 0.4, E.out3)
      const al = dir > 0 ? 'left' : 'right'
      c.save()
      c.globalAlpha *= kt
      c.translate(dir * (1 - kt) * -s * 2, 0)
      text(c, m.s('text'), nx, by - s * 2.6, { size: s * 4, weight: 900, fam: 'sans', color: acc, align: al, shadow: HALO, blur: s * 1.2 })
      const ks = m.k(0.85, 0.5, E.out3)
      m.s('sub')
        .split('\n')
        .slice(0, 3)
        .forEach((ln, i) => text(c, ln, nx, by + s * 1.6 + i * s * 3.4, { size: s * 2.7, weight: 700, fam: 'sans', color: '#FFFFFF', align: al, a: ks, shadow: HALO, blur: s * 1.2 }))
      c.restore()
    }
  })
  // B-NEXT
]

/** 画一张表情脸：shock / laugh / cry / angry / love；R 半径，t 时间 */
function emojiFace(c: C, mood: string, R: number, t: number): void {
  const angry = mood === 'angry'
  dot(c, 0, 0, R, radial(c, -R * 0.3, -R * 0.35, 0, R * 1.3, angry ? ['#FFB199', '#FF5A3C', '#C81E1E'] : ['#FFF3A6', '#FFD23F', '#F2A007']))
  if (mood === 'shock') {
    c.save()
    c.beginPath()
    c.arc(0, 0, R, 0, Math.PI * 2)
    c.clip()
    c.fillStyle = lin(c, 0, -R, 0, -R * 0.1, ['rgba(70,110,230,0.75)', 'rgba(70,110,230,0)'])
    c.fillRect(-R, -R, R * 2, R)
    c.restore()
  }
  const ink = '#3B2A12'
  c.fillStyle = ink
  c.strokeStyle = ink
  c.lineCap = 'round'
  c.lineWidth = R * 0.09
  const eyeY = -R * 0.18
  if (mood === 'shock') {
    for (const sx of [-1, 1]) {
      dot(c, sx * R * 0.35, eyeY, R * 0.17, '#FFFFFF')
      dot(c, sx * R * 0.35, eyeY, R * 0.08, ink)
    }
    c.fillStyle = ink
    c.beginPath()
    c.ellipse(0, R * 0.42, R * 0.17, R * 0.24 + Math.sin(t * 6) * R * 0.02, 0, 0, Math.PI * 2)
    c.fill()
  } else if (mood === 'laugh' || mood === 'cry') {
    const laugh = mood === 'laugh'
    for (const sx of [-1, 1]) {
      c.beginPath()
      if (laugh) c.arc(sx * R * 0.35, eyeY + R * 0.06, R * 0.15, Math.PI * 1.1, Math.PI * 1.9)
      else c.arc(sx * R * 0.35, eyeY - R * 0.02, R * 0.15, Math.PI * 0.1, Math.PI * 0.9)
      c.stroke()
    }
    c.beginPath()
    if (laugh) {
      c.moveTo(-R * 0.48, R * 0.18)
      c.quadraticCurveTo(0, R * 0.95, R * 0.48, R * 0.18)
      c.closePath()
      c.fill()
      c.fillStyle = '#E8505B'
      c.beginPath()
      c.ellipse(0, R * 0.5, R * 0.2, R * 0.1, 0, 0, Math.PI * 2)
      c.fill()
    } else {
      c.arc(0, R * 0.62, R * 0.28, Math.PI * 1.15, Math.PI * 1.85)
      c.stroke()
    }
    // 泪
    for (const sx of [-1, 1]) {
      const k = (t * (laugh ? 1.4 : 0.9) + (sx > 0 ? 0.5 : 0)) % 1
      const tx = sx * R * (laugh ? 0.6 : 0.36)
      const ty = eyeY + R * 0.15 + k * R * (laugh ? 0.25 : 0.7)
      c.fillStyle = rgba('#5EC8FF', 1 - k * 0.6)
      c.beginPath()
      c.moveTo(tx, ty - R * 0.14)
      c.quadraticCurveTo(tx + R * 0.1, ty + R * 0.02, tx, ty + R * 0.08)
      c.quadraticCurveTo(tx - R * 0.1, ty + R * 0.02, tx, ty - R * 0.14)
      c.fill()
    }
  } else if (angry) {
    for (const sx of [-1, 1]) {
      c.beginPath()
      c.moveTo(sx * R * 0.55, eyeY - R * 0.22)
      c.lineTo(sx * R * 0.15, eyeY - R * 0.08)
      c.stroke()
      dot(c, sx * R * 0.33, eyeY + R * 0.06, R * 0.08, ink)
    }
    c.beginPath()
    c.arc(0, R * 0.62, R * 0.26, Math.PI * 1.2, Math.PI * 1.8)
    c.stroke()
  } else {
    // love：心形眼一跳一跳
    const b = 1 + Math.max(0, Math.sin(t * 7)) * 0.18
    for (const sx of [-1, 1]) {
      const hx = sx * R * 0.35
      const hs = R * 0.36 * b
      c.fillStyle = '#FF2D55'
      c.beginPath()
      c.moveTo(hx, eyeY + hs * 0.35)
      c.bezierCurveTo(hx - hs * 0.7, eyeY - hs * 0.1, hx - hs * 0.35, eyeY - hs * 0.65, hx, eyeY - hs * 0.25)
      c.bezierCurveTo(hx + hs * 0.35, eyeY - hs * 0.65, hx + hs * 0.7, eyeY - hs * 0.1, hx, eyeY + hs * 0.35)
      c.fill()
    }
    c.beginPath()
    c.arc(0, R * 0.2, R * 0.3, Math.PI * 0.15, Math.PI * 0.85)
    c.stroke()
  }
  // 高光
  c.fillStyle = 'rgba(255,255,255,0.35)'
  c.beginPath()
  c.ellipse(-R * 0.38, -R * 0.62, R * 0.28, R * 0.13, -0.5, 0, Math.PI * 2)
  c.fill()
}

const CALLOUT_C: MotionAssetDef[] = [
  motion({
    id: 'cal-corner-ribbon',
    name: '角落斜绶带',
    cat: 'callout',
    sec: 5,
    build: 0.9,
    note: '画面一角斜着拉出一条宽绶带（像包装盒 / 海报角上的促销带），两端有折进去的深色暗角，绶带上是加粗大字，沿斜线从角外滑进来，之后每隔几秒扫过一道光。限时优惠、首发、福利、独家、新人专享、「本期重点」角标',
    params: [P.text('text', '文字', '限时福利'), P.pick('corner', '位置', 'tr', [
      ['tl', '左上'],
      ['tr', '右上'],
      ['bl', '左下'],
      ['br', '右下']
    ]), P.accent('#E11D48')],
    draw(m) {
      const { c, T, w, h } = m
      const acc = m.col('accent', '#E11D48')
      const cn = m.s('corner', 'tr')
      const right = cn[1] === 'r'
      const bottom = cn[0] === 'b'
      const D = Math.min(w, h) * (m.P ? 0.46 : 0.4)
      const band = D * 0.2
      const k = m.k(0, 0.55, E.out3)
      if (k <= 0) return
      const off = (1 - k) * D * 0.9
      c.save()
      c.translate(right ? w : 0, bottom ? h : 0)
      c.scale(right ? -1 : 1, bottom ? -1 : 1)
      // 现在只需要按「左上角」来画
      c.translate(-off * 0.7, -off * 0.7)
      c.rotate(-Math.PI / 4)
      const L = D * 2.2
      const y = D * 0.5
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.45)'
      c.shadowBlur = band * 0.4
      fillRR(c, -L / 2, y - band / 2, L, band, 0, lin(c, 0, y - band / 2, 0, y + band / 2, [mixColor(acc, '#FFFFFF', 0.18), acc, shade(acc, -0.25)]))
      c.restore()
      fillRR(c, -L / 2, y - band / 2 + band * 0.1, L, Math.max(1, band * 0.04), 0, 'rgba(255,255,255,0.45)')
      fillRR(c, -L / 2, y + band / 2 - band * 0.14, L, Math.max(1, band * 0.04), 0, 'rgba(255,255,255,0.45)')
      const ks = ((T - 0.6) % 3) / 0.8
      if (T > 0.6 && ks < 1) sheen(c, -L / 2, y - band / 2, L, band, ks, 0)
      c.save()
      // 文字始终正着读：右上 / 左下翻过来的情况下补一个翻转
      c.scale(right ? -1 : 1, bottom ? -1 : 1)
      text(c, m.s('text'), 0, (bottom ? -y : y) + band * 0.04, { size: band * 0.52, weight: 900, fam: 'sans', color: '#FFFFFF', ls: band * 0.06, maxW: D * 0.85 })
      c.restore()
      c.restore()
    }
  }),
  motion({
    id: 'cal-emoji-react',
    name: '表情包大反应',
    cat: 'callout',
    sec: 4,
    build: 1.0,
    note: '一张手绘的大表情脸弹簧一样弹出来并一直轻轻晃：震惊（额头发蓝、瞪眼 O 嘴、头顶冒汗）、笑哭（眯眼大笑、眼泪往外飙）、哭（委屈嘴、两行泪往下流）、生气（整张脸涨红、竖眉、头顶冒气）、心动（心形眼一跳一跳）；脸下面一个白底胶囊写着对应的话。综艺反应、吐槽、情绪点、评论区梗',
    params: [
      P.pick('mood', '表情', 'shock', [
        ['shock', '震惊'],
        ['laugh', '笑哭'],
        ['cry', '哭了'],
        ['angry', '生气'],
        ['love', '心动']
      ]),
      P.text('text', '文字（空 = 默认）', ''),
      ...at(0.8, 0.3)
    ],
    draw(m) {
      const { c, t, T } = m
      const s = S(m)
      const mood = m.s('mood', 'shock')
      const R = s * 10
      const [p0x, p0y] = TP(m, 0.8, 0.3)
      const [cx, cy] = keepIn(m, p0x, p0y, R * 2.8, R * 3.4)
      if (T <= 0) return
      const sp = spring(T, 13, 0.32)
      const wob = Math.sin(t * 2.6) * 0.07
      c.save()
      c.translate(cx, cy)
      c.rotate(wob)
      c.scale(sp, sp)
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.45)'
      c.shadowBlur = s * 2.4
      c.shadowOffsetY = s * 0.6
      dot(c, 0, 0, R, '#000000')
      c.restore()
      emojiFace(c, mood, R, t)
      if (mood === 'shock') {
        const k = (t * 0.8) % 1
        c.fillStyle = rgba('#7FD3FF', 1 - k * 0.5)
        const dx = R * 0.85
        const dy = -R * 0.55 + k * R * 0.5
        c.beginPath()
        c.moveTo(dx, dy - R * 0.22)
        c.quadraticCurveTo(dx + R * 0.16, dy + R * 0.04, dx, dy + R * 0.12)
        c.quadraticCurveTo(dx - R * 0.16, dy + R * 0.04, dx, dy - R * 0.22)
        c.fill()
      }
      if (mood === 'angry') {
        for (const sx of [-1, 1]) {
          const k = (t * 1.1 + (sx > 0 ? 0.5 : 0)) % 1
          dot(c, sx * R * 0.7, -R * (1.0 + k * 0.6), R * (0.14 + k * 0.16), rgba('#FFFFFF', (1 - k) * 0.85))
        }
      }
      c.restore()
      const defs: Record<string, string> = { shock: '震惊！', laugh: '笑不活了', cry: '破防了', angry: '气死我了', love: '爱了爱了' }
      const label = m.s('text') || defs[mood] || ''
      const kt = m.k(0.35, 0.4, E.outBack)
      if (kt > 0 && label) {
        c.save()
        c.translate(cx, cy + R * 1.45)
        c.rotate(-0.04)
        c.scale(kt, kt)
        pill(c, label, 0, 0, { size: s * 3.2, bg: '#FFFFFF', color: INK, weight: 900, padX: s * 1.5, h: s * 5.4, align: 'center', stroke: INK })
        c.restore()
      }
    }
  }),
  motion({
    id: 'cal-line-label',
    name: '极简引线标注',
    cat: 'callout',
    sec: 5,
    build: 1.4,
    note: '产品官网式的极简标注：目标点一个小实心点 + 细圆环，一根细白线先斜着向上拉出、再转成水平线，横线上方是一行干净的大标题、下方一行小字说明，文字跟着横线从拐点处「推」出来。产品卖点、参数亮点、设备部件、建筑 / 景点细节标注，高级感优先',
    params: [P.text('text', '标题', '4800 万像素主摄'), P.text('sub', '说明', '1/1.28 英寸大底 · 夜景更干净'), ...at(0.34, 0.5), P.num('len', '引线长度', 10, 4, 30, 0.5), P.accent('#FFFFFF')],
    draw(m) {
      const { c, t } = m
      const col = m.col('accent', '#FFFFFF')
      const s = S(m)
      const [tx, ty] = TP(m, 0.34, 0.5)
      let f1 = s * 4
      let f2 = s * 2.6
      const w1 = measure(c, m.s('text'), { size: f1, weight: 700, fam: 'sans' })
      const w2 = measure(c, m.s('sub'), { size: f2, weight: 500, fam: 'sans' })
      let TW = Math.max(w1, w2) + s * 2
      const dg = s * m.n('len', 10) * (m.P ? 0.55 : 1)
      const z = zone(m)
      const roomR = z.R - (tx + dg)
      const roomL = tx - dg - z.L
      const right = roomR >= TW ? true : roomL >= TW ? false : roomR >= roomL
      const room = right ? roomR : roomL
      if (TW > room && room > s * 6) {
        const q = Math.max(0.8, room / TW)
        f1 *= q
        f2 *= q
        TW = room
      }
      const up = ty - dg > m.h * 0.12
      const sx = right ? 1 : -1
      const sy = up ? -1 : 1
      const ex = tx + sx * dg
      const ey = ty + sy * dg
      const k0 = m.k(0, 0.3, E.outBack)
      if (k0 <= 0) return
      const br = 1 + Math.sin(t * 3) * 0.08
      c.save()
      c.shadowColor = HALO
      c.shadowBlur = s * 1.2
      dot(c, tx, ty, s * 0.7 * k0, col)
      c.strokeStyle = rgba(col, 0.8)
      c.lineWidth = Math.max(1.2, s * 0.22)
      c.beginPath()
      c.arc(tx, ty, s * 1.7 * k0 * br, 0, Math.PI * 2)
      c.stroke()
      const k1 = m.k(0.2, 0.4, E.io2)
      const k2 = m.k(0.55, 0.55, E.out3)
      const hx = ex + sx * TW * k2
      if (k1 > 0) polyline(c, [[tx + sx * s * 1.2, ty + sy * s * 1.2], [ex, ey], [hx, ey]], k1, col, Math.max(1.2, s * 0.22))
      c.restore()
      if (k2 > 0) {
        c.save()
        c.beginPath()
        if (right) c.rect(ex, ey - f1 * 2, TW * k2 + s, f1 * 4)
        else c.rect(ex - TW * k2 - s, ey - f1 * 2, TW * k2 + s, f1 * 4)
        c.clip()
        const ox = (1 - k2) * -sx * s * 4
        const ax = right ? ex + s * 0.6 + ox : ex - s * 0.6 + ox
        const al = right ? 'left' : 'right'
        text(c, m.s('text'), ax, ey - f1 * 0.75, { size: f1, weight: 700, fam: 'sans', color: col, align: al, shadow: HALO, blur: s * 1.2, maxW: TW - s * 1.2 })
        text(c, m.s('sub'), ax, ey + f2 * 0.95, { size: f2, weight: 500, fam: 'sans', color: rgba(col, 0.8), align: al, shadow: HALO, blur: s * 1.2, maxW: TW - s * 1.2 })
        c.restore()
      }
    }
  }),
  motion({
    id: 'cal-radar-ping',
    name: '雷达锁定',
    cat: 'callout',
    sec: 5,
    build: 1.4,
    note: '科技感雷达定位：目标点周围几圈细同心圆和十字刻度，一束扇形扫描光绕着圆心一圈圈转，扫过的地方闪出几个小光点；中心点按节奏发出脉冲，旁边一个等宽字体的小面板逐字打出「TARGET LOCKED」和坐标 / 说明。地图定位、找目标、侦查感、科技发布会、游戏感标注',
    params: [P.text('text', '标题', 'TARGET LOCKED'), P.text('sub', '说明', 'N 30.25°  E 120.16°'), ...at(0.6, 0.4), P.num('rr', '雷达大小', 11, 5, 24, 0.5), P.accent('#22FF9C')],
    draw(m) {
      const { c, t, T } = m
      const acc = m.col('accent', '#22FF9C')
      const s = S(m)
      const [tx, ty] = TP(m, 0.6, 0.4)
      const R = s * m.n('rr', 11)
      const k0 = m.k(0, 0.5, E.out3)
      if (k0 <= 0) return
      c.save()
      c.globalAlpha *= k0
      // 扫描扇形
      const a0 = t * 2.4
      c.save()
      c.globalCompositeOperation = 'lighter'
      for (let i = 0; i < 6; i++) {
        c.fillStyle = rgba(acc, 0.1 * (1 - i / 6))
        c.beginPath()
        c.moveTo(tx, ty)
        c.arc(tx, ty, R * k0, a0 - (i + 1) * 0.12, a0 - i * 0.12)
        c.closePath()
        c.fill()
      }
      c.restore()
      c.strokeStyle = rgba(acc, 0.55)
      c.lineWidth = Math.max(1, s * 0.18)
      for (const f of [0.35, 0.68, 1]) {
        c.beginPath()
        c.arc(tx, ty, R * f * k0, 0, Math.PI * 2)
        c.stroke()
      }
      c.beginPath()
      c.moveTo(tx - R * 1.15, ty)
      c.lineTo(tx + R * 1.15, ty)
      c.moveTo(tx, ty - R * 1.15)
      c.lineTo(tx, ty + R * 1.15)
      c.stroke()
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2
        const l = i % 6 === 0 ? s * 1.4 : s * 0.6
        c.beginPath()
        c.moveTo(tx + Math.cos(a) * R, ty + Math.sin(a) * R)
        c.lineTo(tx + Math.cos(a) * (R + l), ty + Math.sin(a) * (R + l))
        c.stroke()
      }
      c.strokeStyle = acc
      c.lineWidth = Math.max(1.5, s * 0.3)
      c.beginPath()
      c.moveTo(tx, ty)
      c.lineTo(tx + Math.cos(a0) * R, ty + Math.sin(a0) * R)
      c.stroke()
      // 光点：扫描线经过后亮起再慢慢暗
      for (let i = 0; i < 5; i++) {
        const ba = hash(i, 8) * Math.PI * 2
        const bd = R * (0.25 + hash(i, 9) * 0.7)
        const diff = (((a0 - ba) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)
        const glowK = Math.max(0, 1 - diff / 2.4)
        if (glowK > 0) dot(c, tx + Math.cos(ba) * bd, ty + Math.sin(ba) * bd, s * 0.55, rgba(acc, glowK))
      }
      const pk = (t * 1.2) % 1
      dot(c, tx, ty, s * (0.9 + pk * 1.6), rgba(acc, (1 - pk) * 0.5))
      dot(c, tx, ty, s * 0.7, acc)
      c.restore()
      // 面板
      const kp = m.k(0.45, 0.35, E.out3)
      if (kp > 0) {
        const f1 = s * 2.4
        const f2 = s * 1.9
        const title = m.s('text')
        const sub = m.s('sub')
        const pw = Math.max(measure(c, title, { size: f1, weight: 700, fam: 'mono' }), measure(c, sub, { size: f2, weight: 500, fam: 'mono' })) + s * 4
        const ph = sub ? s * 8 : s * 5
        const z = zone(m)
        const fitR = tx + R * 1.3 + pw < z.R
        const fitL = tx - R * 1.3 - pw > z.L
        let px: number
        let py: number
        if (fitR || fitL) {
          px = fitR ? tx + R * 1.3 : tx - R * 1.3 - pw
          py = clamp(ty - R * 0.9 - ph / 2, m.h * 0.05, m.h * 0.95 - ph)
        } else {
          px = clamp(tx - pw / 2, z.L, z.R - pw)
          py = ty - R - s * 2.5 - ph > m.h * 0.05 ? ty - R - s * 2.5 - ph : ty + R + s * 2.5
        }
        c.save()
        c.globalAlpha *= kp
        fillRR(c, px, py, pw, ph, s * 0.4, 'rgba(4,16,10,0.78)')
        strokeRR(c, px, py, pw, ph, s * 0.4, rgba(acc, 0.7), Math.max(1, s * 0.18))
        fillRR(c, px, py, s * 0.5, ph, 0, acc)
        const kt = m.k(0.6, 0.8, E.lin)
        text(c, typed(title, kt), px + s * 2, py + s * 2.5, { size: f1, weight: 700, fam: 'mono', color: acc, align: 'left' })
        if (sub) text(c, typed(sub, m.k(1.0, 0.8, E.lin)), px + s * 2, py + s * 5.6, { size: f2, weight: 500, fam: 'mono', color: rgba('#FFFFFF', 0.85), align: 'left' })
        if (T > 0.6 && Math.floor(t * 2) % 2 === 0) fillRR(c, px + pw - s * 1.8, py + s * 1.6, s * 0.9, s * 0.9, 0, acc)
        c.restore()
      }
    }
  }),
  motion({
    id: 'cal-flag-pin',
    name: '插旗打卡',
    cat: 'callout',
    sec: 5,
    build: 1.3,
    note: '在目标点「插」一面小旗：地面先出现一个小落点和阴影，一根细旗杆从下往上长出来，顶端的旗面从杆子上展开、随风一直飘动（旗面是波浪变形的），旗上写字，杆顶一颗金色小圆头。打卡地点、里程碑、终点 / 目标、「我们今天要到这里」、地图路线标点',
    params: [P.text('text', '旗上文字', '今日目标'), ...at(0.55, 0.62), P.num('pole', '旗杆高度', 22, 10, 50, 0.5), P.accent('#EF4444')],
    draw(m) {
      const { c, t } = m
      const acc = m.col('accent', '#EF4444')
      const s = S(m)
      const [tx, ty] = TP(m, 0.55, 0.62)
      const PH = s * m.n('pole', 22)
      const k0 = m.k(0, 0.25, E.out3)
      if (k0 <= 0) return
      c.fillStyle = 'rgba(0,0,0,0.35)'
      c.beginPath()
      c.ellipse(tx, ty, s * 3 * k0, s * 0.9 * k0, 0, 0, Math.PI * 2)
      c.fill()
      const kp = m.k(0.1, 0.45, E.out3)
      const top = ty - PH * kp
      fillRR(c, tx - s * 0.3, top, s * 0.6, ty - top, s * 0.3, lin(c, tx - s * 0.3, 0, tx + s * 0.3, 0, ['#F3F4F6', '#9CA3AF']))
      dot(c, tx, top, s * 0.9, '#FBBF24')
      const kf = m.k(0.45, 0.6, E.out3)
      if (kf > 0) {
        const label = m.s('text')
        const fsz = s * 3.8
        const FW = (measure(c, label, { size: fsz, weight: 900, fam: 'sans' }) + s * 6) * kf
        const FH = fsz * 2.1
        const dir = tx + FW > zone(m).R ? -1 : 1
        const y0 = top + s * 0.6
        const amp = s * 0.9
        const wave = (x: number): number => Math.sin(x / (s * 6) - t * 5) * amp * (x / Math.max(1, FW))
        c.save()
        c.shadowColor = 'rgba(0,0,0,0.35)'
        c.shadowBlur = s * 1.2
        c.beginPath()
        const n = 16
        for (let i = 0; i <= n; i++) {
          const x = (FW * i) / n
          const px = tx + dir * x
          const py = y0 + wave(x)
          if (i) c.lineTo(px, py)
          else c.moveTo(px, py)
        }
        for (let i = n; i >= 0; i--) {
          const x = (FW * i) / n
          c.lineTo(tx + dir * x, y0 + FH + wave(x) - (x / Math.max(1, FW)) * s * 0.6)
        }
        c.closePath()
        c.fillStyle = lin(c, tx, 0, tx + dir * FW, 0, [shade(acc, -0.15), acc, mixColor(acc, '#FFFFFF', 0.15), acc])
        c.fill()
        c.restore()
        if (kf > 0.6) {
          const mx = FW / 2
          text(c, label, tx + dir * mx, y0 + FH / 2 + wave(mx), { size: fsz, weight: 900, fam: 'sans', color: '#FFFFFF', a: clamp((kf - 0.6) / 0.4) })
        }
      }
    }
  }),
  motion({
    id: 'cal-sound-on',
    name: '打开声音提示',
    cat: 'callout',
    sec: 4.5,
    build: 1.2,
    note: '白色圆形按钮里的喇叭先是静音状态（一道红色斜杠），斜杠「嗖」地缩回消失、喇叭变成强调色，随后三道声波弧线一圈圈从喇叭口往外扩散；按钮旁弹出胶囊「打开声音」，并带一个轻微的上下跳动。视频开头提醒开声音、ASMR / 音乐 / 配音类内容、「戴上耳机听」',
    params: [P.text('text', '文字', '打开声音'), ...at(0.82, 0.2), P.accent('#3B82F6')],
    draw(m) {
      const { c, t, T } = m
      const acc = m.col('accent', '#3B82F6')
      const s = S(m)
      const R = s * 6.5
      const label = m.s('text')
      const pw = label ? measure(c, label, { size: s * 3.8, weight: 900, fam: 'sans' }) + s * 4 : 0
      const [p0x, p0y] = TP(m, 0.82, 0.2)
      const left = p0x > m.w * 0.5
      const [cx, cy] = keepIn(m, p0x + (left ? pw / 2 : -pw / 2), p0y, R * 2.4 + pw + s * 2, R * 2.4)
      const bx = cx + (left ? pw / 2 + s : -(pw / 2 + s))
      const kp = m.k(0, 0.4, E.outBack)
      if (kp <= 0) return
      const bob = T > 1 ? Math.sin(t * 3) * s * 0.4 : 0
      c.save()
      c.translate(bx, cy + bob)
      c.scale(kp, kp)
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.4)'
      c.shadowBlur = s * 2
      dot(c, 0, 0, R, '#FFFFFF')
      c.restore()
      const on = T > 0.75
      const sc = on ? acc : '#6B7280'
      // 喇叭
      c.fillStyle = sc
      c.beginPath()
      c.moveTo(-R * 0.5, -R * 0.18)
      c.lineTo(-R * 0.28, -R * 0.18)
      c.lineTo(R * 0.02, -R * 0.45)
      c.lineTo(R * 0.02, R * 0.45)
      c.lineTo(-R * 0.28, R * 0.18)
      c.lineTo(-R * 0.5, R * 0.18)
      c.closePath()
      c.fill()
      // 静音斜杠
      const kx = 1 - m.k(0.45, 0.3, E.in2)
      if (kx > 0) {
        c.strokeStyle = '#EF4444'
        c.lineWidth = R * 0.12
        c.lineCap = 'round'
        c.beginPath()
        c.moveTo(-R * 0.55, -R * 0.55)
        c.lineTo(lerp(-R * 0.55, R * 0.55, kx), lerp(-R * 0.55, R * 0.55, kx))
        c.stroke()
      }
      if (on) {
        for (let i = 0; i < 3; i++) {
          const k = (((T - 0.75) * 1.3 + i / 3) % 1)
          const r = R * (0.25 + k * 0.5)
          c.strokeStyle = rgba(acc, Math.sin(k * Math.PI))
          c.lineWidth = R * 0.09
          c.beginPath()
          c.arc(R * 0.02, 0, r, -0.8, 0.8)
          c.stroke()
        }
      }
      c.restore()
      const kt = m.k(0.85, 0.4, E.outBack)
      if (kt > 0 && label) {
        c.save()
        c.translate(bx + (left ? -1 : 1) * (R + s * 1.2), cy + bob)
        c.scale(kt, kt)
        pill(c, label, 0, 0, { size: s * 3.8, bg: acc, color: '#FFFFFF', weight: 900, padX: s * 2, h: s * 6.6, align: left ? 'right' : 'left', stroke: '#FFFFFF' })
        c.restore()
      }
    }
  }),
  motion({
    id: 'cal-tape-label',
    name: '和纸胶带标签',
    cat: 'callout',
    sec: 5,
    build: 0.9,
    note: '一截半透明的和纸胶带斜着「啪」地贴上画面：两端是手撕的锯齿毛边，胶带上有细斜纹和小圆点花纹，透出一点底下的画面；上面用手写体写着一个词，贴上时带一点压扁回弹。手帐风 vlog、生活记录、日期 / 地点小标、穿搭 / 好物标注',
    params: [P.text('text', '文字', 'Day 03 · 京都'), ...at(0.26, 0.2), P.num('rot', '倾斜角度', -6, -30, 30, 1, '°'), P.accent('#F9A8D4')],
    draw(m) {
      const { c } = m
      const acc = m.col('accent', '#F9A8D4')
      const s = S(m)
      const label = m.s('text')
      const fsz = s * 3.8
      const tw = measure(c, label, { size: fsz, weight: 700, fam: 'hand' })
      const W = tw + s * 9
      const H = fsz * 1.9
      const [p0x, p0y] = TP(m, 0.26, 0.2)
      const [cx, cy] = keepIn(m, p0x, p0y, W * 1.05, H * 2)
      const k = m.k(0, 0.3, E.out3)
      if (k <= 0) return
      const sq = m.T > 0.3 && m.T < 0.5 ? Math.sin(((m.T - 0.3) / 0.2) * Math.PI) * 0.05 : 0
      c.save()
      c.translate(cx, cy)
      c.rotate((m.n('rot', -6) * Math.PI) / 180)
      c.scale(lerp(1.35, 1, k) + sq, lerp(1.35, 1, k) - sq)
      c.globalAlpha *= clamp(k * 2)
      // 胶带外形（两端锯齿）
      const tooth = s * 0.9
      const nT = Math.max(4, Math.round(H / tooth))
      const path = (): void => {
        c.beginPath()
        c.moveTo(-W / 2, -H / 2)
        c.lineTo(W / 2, -H / 2)
        for (let i = 1; i <= nT; i++) c.lineTo(W / 2 + (i % 2 ? -tooth * 0.6 : 0) + (hash(i, 2) - 0.5) * tooth * 0.4, -H / 2 + (H * i) / nT)
        c.lineTo(-W / 2, H / 2)
        for (let i = nT - 1; i >= 0; i--) c.lineTo(-W / 2 + (i % 2 ? tooth * 0.6 : 0) + (hash(i, 5) - 0.5) * tooth * 0.4, -H / 2 + (H * i) / nT)
        c.closePath()
      }
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.25)'
      c.shadowBlur = s
      c.shadowOffsetY = s * 0.3
      path()
      c.fillStyle = rgba(acc, 0.86)
      c.fill()
      c.restore()
      c.save()
      path()
      c.clip()
      c.fillStyle = 'rgba(255,255,255,0.22)'
      for (let x = -W / 2 - H; x < W / 2 + H; x += s * 1.6) {
        c.beginPath()
        c.moveTo(x, H / 2)
        c.lineTo(x + s * 0.5, H / 2)
        c.lineTo(x + s * 0.5 + H, -H / 2)
        c.lineTo(x + H, -H / 2)
        c.closePath()
        c.fill()
      }
      for (let i = 0; i < 10; i++) dot(c, -W / 2 + (W * (i + 0.5)) / 10, (i % 2 ? -1 : 1) * H * 0.34, s * 0.32, 'rgba(255,255,255,0.55)')
      c.restore()
      text(c, label, 0, s * 0.2, { size: fsz, weight: 700, fam: 'hand', color: INK })
      c.restore()
    }
  }),
  motion({
    id: 'cal-block-arrow',
    name: '粗箭头 往这看',
    cat: 'callout',
    sec: 4.5,
    build: 1.0,
    note: '一个厚实的立体大箭头（强调色渐变、白描边、底下一层深色厚度）从画面外冲进来指向目标点，到位后一下一下往前「顶」；箭身里面写着白色粗体字，字始终保持正向可读。方向自动朝向目标，也可以指定上下左右。往下看、看评论区、看左边 / 右边、「答案在这」',
    params: [
      P.text('text', '箭头上的字', '往这看'),
      ...at(0.5, 0.62),
      P.pick('dir', '箭头指向', 'down', [
        ['down', '向下'],
        ['up', '向上'],
        ['left', '向左'],
        ['right', '向右']
      ]),
      P.accent('#FF6B00')
    ],
    draw(m) {
      const { c, T } = m
      const acc = m.col('accent', '#FF6B00')
      const s = S(m)
      const [tx, ty] = TP(m, 0.5, 0.62)
      const d = m.s('dir', 'down')
      const ang = d === 'up' ? -Math.PI / 2 : d === 'left' ? Math.PI : d === 'right' ? 0 : Math.PI / 2
      const label = m.s('text')
      const fsz = s * 3.4
      const tw = label ? measure(c, label, { size: fsz, weight: 900, fam: 'sans' }) : 0
      const vert = d === 'up' || d === 'down'
      const BW = vert ? Math.max(s * 9, tw + s * 3) : fsz * 2.2
      const L = vert ? s * 16 : tw + s * 14
      const HW = BW * 1.7
      const HL = Math.max(s * 6, HW * 0.55)
      const k = m.k(0, 0.45, E.outBack)
      if (k <= 0) return
      const per = 0.6
      const nudge = T > 0.5 ? Math.abs(Math.sin(((T - 0.5) / per) * Math.PI)) * s * 2 : 0
      const back = (1 - k) * Math.max(m.w, m.h) * 0.5 + s * 1.5 + (s * 2 - nudge)
      c.save()
      c.translate(tx - Math.cos(ang) * back, ty - Math.sin(ang) * back)
      c.rotate(ang)
      // 指尖在原点，箭身朝 -x
      const shape = (): void => {
        c.beginPath()
        c.moveTo(0, 0)
        c.lineTo(-HL, -HW / 2)
        c.lineTo(-HL, -BW / 2)
        c.lineTo(-HL - L, -BW / 2)
        c.lineTo(-HL - L + BW * 0.35, 0)
        c.lineTo(-HL - L, BW / 2)
        c.lineTo(-HL, BW / 2)
        c.lineTo(-HL, HW / 2)
        c.closePath()
      }
      c.save()
      c.translate(s * 0.7, s * 0.9)
      shape()
      c.fillStyle = 'rgba(0,0,0,0.4)'
      c.fill()
      c.restore()
      shape()
      c.fillStyle = lin(c, 0, -HW / 2, 0, HW / 2, [mixColor(acc, '#FFFFFF', 0.25), acc, shade(acc, -0.25)])
      c.fill()
      c.strokeStyle = '#FFFFFF'
      c.lineWidth = Math.max(2, s * 0.5)
      c.lineJoin = 'round'
      c.stroke()
      if (label) {
        c.save()
        c.translate(-HL - L / 2 + BW * 0.1, 0)
        c.rotate(-ang)
        text(c, label, 0, s * 0.15, { size: fsz, weight: 900, fam: 'sans', color: '#FFFFFF', shadow: 'rgba(0,0,0,0.3)', blur: s * 0.5, maxW: vert ? BW - s : L })
        c.restore()
      }
      c.restore()
    }
  }),
  motion({
    id: 'cal-focus-lines',
    name: '漫画集中线',
    cat: 'callout',
    sec: 3.5,
    build: 0.4,
    note: '日漫式的集中线：从画面四周往目标点射进来一圈粗细不一的尖刺线条（中间留出一块干净的圆），线条每一帧都轻微重新排布、抖动，制造「冲击感」；目标点上方可选一行带粗描边的漫画字（如「！？」「什么！」）。人物震惊、关键时刻、重大发现、高能瞬间、搞笑反转',
    params: [P.text('text', '漫画字', '！？'), ...at(0.5, 0.42), P.num('hole', '中间留白', 26, 8, 60, 0.5), P.num('dens', '线条密度', 70, 30, 140, 1), P.accent('#FFFFFF')],
    draw(m) {
      const { c, t, w, h } = m
      const col = m.col('accent', '#FFFFFF')
      const s = S(m)
      const [tx, ty] = TP(m, 0.5, 0.42)
      const k = m.k(0, 0.25, E.out3)
      if (k <= 0) return
      const hole = s * m.n('hole', 26)
      const n = Math.round(clamp(m.n('dens', 70), 20, 160))
      const far = Math.hypot(Math.max(tx, w - tx), Math.max(ty, h - ty)) * 1.05
      const fr = Math.floor(t * 12)
      c.save()
      c.globalAlpha *= k * 0.9
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + (hash(i, fr) - 0.5) * (Math.PI * 2 / n) * 0.9
        const r0 = hole * (1 + hash(i, fr + 7) * 0.55) + (1 - k) * far * 0.4
        const wd = s * (0.5 + hash(i, fr + 3) * 1.6)
        const ca = Math.cos(a)
        const sa = Math.sin(a)
        c.fillStyle = i % 5 === 0 ? 'rgba(0,0,0,0.55)' : col
        c.beginPath()
        c.moveTo(tx + ca * r0, ty + sa * r0)
        c.lineTo(tx + ca * far - sa * wd, ty + sa * far + ca * wd)
        c.lineTo(tx + ca * far + sa * wd, ty + sa * far - ca * wd)
        c.closePath()
        c.fill()
      }
      c.restore()
      const label = m.s('text')
      const kt = m.k(0.1, 0.35, E.outBack)
      if (label && kt > 0) {
        const jx = (hash(fr, 1) - 0.5) * s * 0.6
        const jy = (hash(fr, 2) - 0.5) * s * 0.6
        c.save()
        c.translate(tx + jx, ty - hole * 0.62 + jy)
        c.rotate(-0.08)
        c.scale(kt, kt)
        text(c, label, 0, 0, { size: s * 9, weight: 900, fam: 'sans', color: '#FFFFFF', stroke: INK, sw: s * 1.5, shadow: HALO, blur: s })
        c.restore()
      }
    }
  }),
  motion({
    id: 'cal-starburst',
    name: '爆炸星 超值',
    cat: 'callout',
    sec: 4,
    build: 0.9,
    note: '美式波普的爆炸星角标：背后一圈强调色 / 浅色相间的放射条纹慢慢旋转，前面是锯齿爆炸星（粗黑描边 + 错位硬阴影），中间两行粗体字（大字「超值」+ 小字「买一送一」）微微倾斜，弹出时先放大过头再回弹，之后每隔一会儿「嘣」地跳一下。促销、福利、惊喜、重磅、限量款',
    params: [P.text('text', '大字', '超值'), P.text('sub', '小字', '买一送一'), ...at(0.8, 0.26), P.accent('#FFD60A')],
    draw(m) {
      const { c, t, T } = m
      const acc = m.col('accent', '#FFD60A')
      const s = S(m)
      const R = s * 9.5
      const [p0x, p0y] = TP(m, 0.8, 0.26)
      const [cx, cy] = keepIn(m, p0x, p0y, R * 2.9, R * 2.9)
      if (T <= 0) return
      const sp = spring(T, 12, 0.35)
      const hop = T > 1.2 ? Math.max(0, Math.sin(((T - 1.2) % 2.2) / 0.3 * Math.PI)) * ((T - 1.2) % 2.2 < 0.3 ? 0.08 : 0) : 0
      c.save()
      c.translate(cx, cy)
      c.scale(sp * (1 + hop), sp * (1 + hop))
      // 放射条纹
      c.save()
      c.rotate(t * 0.35)
      const n = 18
      const RR = R * 1.38
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * Math.PI * 2
        c.fillStyle = i % 2 ? acc : mixColor(acc, '#FFFFFF', 0.7)
        c.beginPath()
        c.moveTo(0, 0)
        c.arc(0, 0, RR, a0, a0 + (Math.PI * 2) / n)
        c.closePath()
        c.fill()
      }
      c.strokeStyle = INK
      c.lineWidth = Math.max(2.5, s * 0.55)
      c.beginPath()
      c.arc(0, 0, RR, 0, Math.PI * 2)
      c.stroke()
      c.restore()
      const burstPath = (): void => {
        c.beginPath()
        const N = 14
        for (let i = 0; i < N * 2; i++) {
          const a = (i / (N * 2)) * Math.PI * 2 - Math.PI / 2
          const r = i % 2 ? R * 0.78 : R * (1.0 + hash(i, 6) * 0.08)
          if (i) c.lineTo(Math.cos(a) * r, Math.sin(a) * r)
          else c.moveTo(Math.cos(a) * r, Math.sin(a) * r)
        }
        c.closePath()
      }
      c.save()
      c.translate(s * 1.0, s * 1.1)
      burstPath()
      c.fillStyle = INK
      c.fill()
      c.restore()
      burstPath()
      c.fillStyle = lin(c, 0, -R, 0, R, ['#FF4D6D', '#E11D48'])
      c.fill()
      c.strokeStyle = INK
      c.lineWidth = Math.max(2.5, s * 0.55)
      c.lineJoin = 'round'
      c.stroke()
      c.rotate(-0.12)
      const big = m.s('text')
      const sub = m.s('sub')
      const bs = Math.min(R * 0.56, (R * 1.36) / Math.max(1, Array.from(big).length))
      text(c, big, s * 0.35, (sub ? -R * 0.12 : 0) + s * 0.4, { size: bs, weight: 900, fam: 'sans', color: INK })
      text(c, big, 0, sub ? -R * 0.12 : 0, { size: bs, weight: 900, fam: 'sans', color: acc, stroke: INK, sw: s * 0.5 })
      if (sub) text(c, sub, 0, R * 0.4, { size: R * 0.24, weight: 900, fam: 'sans', color: '#FFFFFF', stroke: INK, sw: s * 0.35, maxW: R * 1.3 })
      c.restore()
    }
  })
  // C-NEXT
]

export const CALLOUT: MotionAssetDef[] = [...CALLOUT_A, ...CALLOUT_B, ...CALLOUT_C]
