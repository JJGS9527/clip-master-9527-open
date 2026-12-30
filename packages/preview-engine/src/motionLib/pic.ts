/**
 * 元件 · 图文（pic-）：照片 + 文字的版式动画。分屏图文 / 圆形揭图 / 推镜相框 / 扇形卡片 / 手机样机 / 对比滑杆……
 * 每个都有图片参数（不选图时画占位剪影），文字一律放在卡片 / 暗底 / 渐变遮罩上。
 * 每个是独立设计；参数名避开外层通用控制。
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
  hash,
  icon,
  lerp,
  lin,
  measure,
  mixColor,
  motion,
  ngon,
  onColor,
  para,
  photo,
  photoCircle,
  pill,
  balanceW,
  radial,
  rgba,
  rr,
  scribbleArrow,
  setFont,
  sheen,
  spring,
  star,
  strokeRR,
  text,
  typed,
  countUp,
  wrap,
  zone,
  type M
} from './kit'

const INK = '#14161C'

/** 版式单位：竖屏略放大 */
const U = (m: M): number => m.u * (m.P ? 1.4 : 1.3)
const PY = (def: number): ReturnType<typeof P.num> => P.num('py', '纵向位置', def, 0.1, 0.9, 0.01)
const Y = (m: M, def: number): number => m.h * clamp(m.n('py', def), 0.05, 0.95)

/** 带投影的圆角底 */
function shadowRR(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number | number[], fill: string | CanvasGradient, blur: number, oy = 0): void {
  c.save()
  c.shadowColor = 'rgba(0,0,0,0.45)'
  c.shadowBlur = blur
  c.shadowOffsetY = oy
  fillRR(c, x, y, w, h, r, fill)
  c.restore()
}

/** 推镜：在 (x, y, w, h) 的裁切里画放大 z 倍、平移 (px, py)（-1..1）的图 */
function kenburns(c: CanvasRenderingContext2D, path: string, x: number, y: number, w: number, h: number, r: number | number[], z: number, px: number, py: number, tone: number): void {
  c.save()
  rr(c, x, y, w, h, r)
  c.clip()
  const W = w * z
  const H = h * z
  photo(c, path, x - (W - w) / 2 + ((W - w) / 2) * px, y - (H - h) / 2 + ((H - h) / 2) * py, W, H, 0, tone)
  c.restore()
}

const PIC_A: MotionAssetDef[] = [
  motion({
    id: 'pic-split',
    name: '左图右文 分屏',
    cat: 'pic',
    sec: 6,
    build: 1.8,
    note: '杂志式分屏图文卡：照片从左往右「擦」出来并缓慢推镜，右侧深色栏依次滑入强调色小眉题、两行大标题、一根细分隔线和一段说明文字。竖屏自动变成上图下文。目的地介绍、产品 / 人物介绍、章节开篇、知识卡片',
    params: [P.image('img', '图片'), P.text('tag', '眉题', 'DESTINATION · 目的地'), P.text('text', '标题', '洱海边的\n慢生活'), P.text('body', '说明', '骑车绕湖一圈 120 公里，路过白族村落、稻田和晚霞，适合什么都不想的三天两夜。'), PY(0.5), P.accent('#F2B66D')],
    draw(m) {
      const { c, t } = m
      const acc = m.col('accent', '#F2B66D')
      const u = U(m)
      const z = zone(m)
      const cy = Y(m, 0.5)
      const k0 = m.k(0, 0.45, E.out3)
      if (k0 <= 0) return
      const W = m.P ? z.W : Math.min(z.W, m.w * 0.8)
      const H = m.P ? m.h * 0.62 : m.h * 0.58
      const x0 = z.cx - W / 2
      const y0 = cy - H / 2
      const r = u * 1.6
      const imgW = m.P ? W : W * 0.52
      const imgH = m.P ? H * 0.5 : H
      c.save()
      c.globalAlpha *= k0
      c.translate(0, (1 - k0) * u * 3)
      shadowRR(c, x0, y0, W, H, r, '#121419', u * 3, u)
      const kw = m.k(0.15, 0.8, E.io3)
      if (kw > 0) {
        c.save()
        c.beginPath()
        c.rect(x0, y0, imgW * kw, m.P ? imgH : H)
        c.clip()
        kenburns(c, m.s('img'), x0, y0, imgW, imgH, m.P ? [r, r, 0, 0] : [r, 0, 0, r], 1.12 - 0.08 * clamp(t / 6), -0.4 + 0.8 * clamp(t / 6), 0, 205)
        c.restore()
        // 擦除边的亮线
        if (kw < 1) {
          c.fillStyle = rgba(acc, 0.9)
          c.fillRect(x0 + imgW * kw - u * 0.2, y0, u * 0.4, imgH)
        }
      }
      const tx = m.P ? x0 + u * 3.2 : x0 + imgW + u * 3.6
      const tw = m.P ? W - u * 6.4 : W - imgW - u * 7.2
      let ty = m.P ? y0 + imgH + u * 4 : y0 + H * 0.2
      const step = (i: number): number => m.k(0.5 + i * 0.14, 0.5, E.out3)
      const k1 = step(0)
      if (m.s('tag')) {
        text(c, m.s('tag'), tx + (1 - k1) * u * 3, ty, { size: u * 1.6, weight: 800, fam: 'sans', color: acc, align: 'left', a: k1, ls: u * 0.25, maxW: tw })
        ty += u * 3.6
      }
      const k2 = step(1)
      const lines = m.s('text').split('\n').slice(0, 3)
      const ts = Math.min(u * (m.P ? 5 : 4.6), tw / Math.max(1, ...lines.map((l) => Array.from(l).length)) * 1.05)
      lines.forEach((l, i) => {
        text(c, l, tx + (1 - k2) * u * 4, ty + ts * 0.5 + i * ts * 1.18, { size: ts, weight: 900, fam: 'serif', color: '#FFFFFF', align: 'left', a: k2, maxW: tw })
      })
      ty += lines.length * ts * 1.18 + u * 1.4
      const k3 = step(2)
      c.fillStyle = rgba('#FFFFFF', 0.35)
      c.fillRect(tx, ty, u * 8 * k3, Math.max(1, u * 0.18))
      ty += u * 2.6
      const k4 = step(3)
      if (m.s('body')) para(c, m.s('body'), tx, ty, { size: u * 1.9, weight: 500, fam: 'sans', maxW: tw, lh: 1.6, lines: m.P ? 4 : 5, color: 'rgba(255,255,255,0.78)', align: 'left', a: k4 })
      c.restore()
    }
  }),
  motion({
    id: 'pic-circle-reveal',
    name: '圆形扩散揭图',
    cat: 'pic',
    sec: 5,
    build: 1.8,
    note: '一个小圆点在画面上亮起，照片从圆心向外「扩散」成一个大圆形画框（边缘一圈强调色描边同步画满一周），外面一圈虚线环慢慢转、上面跑着一颗小光点；圆下方弹出强调色胶囊标签和一行大字标题。人物 / 嘉宾登场、地点 / 美食特写、作品展示、「今天的主角是 TA」',
    params: [P.image('img', '图片'), P.text('tag', '标签', '本期嘉宾'), P.text('text', '标题', '独立摄影师 阿树'), P.num('rad', '圆的大小', 100, 50, 160, 5, '%'), PY(0.42), P.accent('#5EEAD4')],
    draw(m) {
      const { c, t } = m
      const acc = m.col('accent', '#5EEAD4')
      const u = U(m)
      const z = zone(m)
      const cy = Y(m, 0.42)
      const R = Math.min(m.h * 0.24, z.W * 0.36) * clamp(m.n('rad', 100) / 100, 0.3, 2)
      const kr = m.k(0.1, 0.8, E.out4)
      if (m.T <= 0) return
      dot(c, z.cx, cy, u * 0.8 * (1 - kr) + u * 0.2, acc)
      if (kr > 0) {
        c.save()
        c.shadowColor = 'rgba(0,0,0,0.5)'
        c.shadowBlur = u * 3
        dot(c, z.cx, cy, R * kr, '#000000')
        c.restore()
        photoCircle(c, m.s('img'), z.cx, cy, R * kr, 175)
        c.strokeStyle = acc
        c.lineWidth = Math.max(2, u * 0.45)
        c.lineCap = 'round'
        c.beginPath()
        c.arc(z.cx, cy, R * kr + u * 0.2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * kr)
        c.stroke()
      }
      const ko = m.k(0.6, 0.6, E.out3)
      if (ko > 0) {
        const RO = R * 1.13
        c.save()
        c.translate(z.cx, cy)
        c.rotate(t * 0.25)
        c.strokeStyle = rgba('#FFFFFF', 0.5 * ko)
        c.lineWidth = Math.max(1, u * 0.15)
        c.setLineDash([u * 0.8, u * 0.9])
        c.beginPath()
        c.arc(0, 0, RO, 0, Math.PI * 2 * ko)
        c.stroke()
        c.setLineDash([])
        c.restore()
        const a = t * 0.9
        c.save()
        c.globalCompositeOperation = 'lighter'
        dot(c, z.cx + Math.cos(a) * RO, cy + Math.sin(a) * RO, u * 1.4, rgba(acc, 0.25 * ko))
        c.restore()
        dot(c, z.cx + Math.cos(a) * RO, cy + Math.sin(a) * RO, u * 0.5, rgba(acc, ko))
      }
      const kt = m.k(0.9, 0.45, E.outBack)
      const ty = cy + R * 1.13 + u * 3.6
      if (kt > 0 && m.s('tag')) {
        c.save()
        c.translate(z.cx, ty)
        c.scale(kt, kt)
        pill(c, m.s('tag'), 0, 0, { size: u * 1.8, bg: acc, color: onColor(acc), weight: 900, align: 'center', h: u * 3.4, padX: u * 1.5 })
        c.restore()
      }
      const k2 = m.k(1.05, 0.5, E.out3)
      if (k2 > 0) text(c, m.s('text'), z.cx, ty + u * 5.2 + (1 - k2) * u * 2, { size: u * (m.P ? 4.6 : 4.2), weight: 900, fam: 'sans', color: '#FFFFFF', a: k2, shadow: HALO, blur: u * 1.2, maxW: z.W })
    }
  }),
  motion({
    id: 'pic-kenburns',
    name: '推镜相框',
    cat: 'pic',
    sec: 6,
    build: 1.2,
    note: '纪录片式的图片卡：圆角相框里照片一直缓慢地推近并平移（Ken Burns 效果），底部一层渐变暗角上是大标题和一行带定位图标的地点 / 日期信息，卡片入场时一道高光从左上扫到右下。旅行照片、老照片、作品集、回忆、新闻配图',
    params: [P.image('img', '图片'), P.text('text', '标题', '凌晨四点的山顶'), P.text('place', '地点', '四姑娘山 · 大峰'), P.text('date', '日期', '2026.09.18'), P.pick('pan', '推镜方向', 'in', [
      ['in', '推近'],
      ['out', '拉远'],
      ['lr', '左→右平移']
    ]), PY(0.47), P.accent('#FFD166')],
    draw(m) {
      const { c, t } = m
      const acc = m.col('accent', '#FFD166')
      const u = U(m)
      const z = zone(m)
      const cy = Y(m, 0.47)
      const k0 = m.k(0, 0.6, E.out3)
      if (k0 <= 0) return
      const W = m.P ? z.W : Math.min(z.W * 0.82, m.h * 0.62 * 1.6)
      const H = m.P ? W * 1.2 : W / 1.6
      const x0 = z.cx - W / 2
      const y0 = cy - H / 2
      const r = u * 1.8
      const q = clamp(t / Math.max(1, m.D))
      const pan = m.s('pan', 'in')
      const zz = pan === 'out' ? lerp(1.22, 1.04, q) : pan === 'lr' ? 1.16 : lerp(1.04, 1.22, q)
      const px = pan === 'lr' ? lerp(-1, 1, q) : 0.25
      c.save()
      c.globalAlpha *= k0
      const sc = lerp(0.94, 1, k0)
      c.translate(z.cx, cy)
      c.scale(sc, sc)
      c.translate(-z.cx, -cy)
      shadowRR(c, x0, y0, W, H, r, '#000000', u * 4, u * 1.2)
      kenburns(c, m.s('img'), x0, y0, W, H, r, zz, px, -0.2, 200)
      c.save()
      rr(c, x0, y0, W, H, r)
      c.clip()
      c.fillStyle = lin(c, 0, y0 + H * 0.45, 0, y0 + H, ['rgba(0,0,0,0)', 'rgba(0,0,0,0.78)'])
      c.fillRect(x0, y0 + H * 0.45, W, H * 0.55)
      c.restore()
      strokeRR(c, x0, y0, W, H, r, 'rgba(255,255,255,0.18)', Math.max(1, u * 0.12))
      sheen(c, x0, y0, W, H, m.k(0.3, 0.9, E.io2), r)
      const pad = u * 3
      const k1 = m.k(0.5, 0.5, E.out3)
      const ts = u * (m.P ? 4.4 : 3.8)
      text(c, m.s('text'), x0 + pad, y0 + H - pad - u * 3.4 - ts * 0.5 + (1 - k1) * u * 2, { size: ts, weight: 900, fam: 'sans', color: '#FFFFFF', align: 'left', a: k1, maxW: W - pad * 2 })
      const k2 = m.k(0.7, 0.5, E.out3)
      const my = y0 + H - pad - u * 0.8
      icon(c, 'map-pin', x0 + pad + u * 0.9, my, u * 1.8, acc, { lw: 2, a: k2 })
      text(c, m.s('place'), x0 + pad + u * 2.4, my, { size: u * 1.75, weight: 600, fam: 'sans', color: 'rgba(255,255,255,0.88)', align: 'left', a: k2 })
      if (m.s('date')) text(c, m.s('date'), x0 + W - pad, my, { size: u * 1.6, weight: 600, fam: 'mono', color: rgba(acc, 0.95), align: 'right', a: k2 })
      c.restore()
    }
  }),
  motion({
    id: 'pic-fan',
    name: '照片扇形展开',
    cat: 'pic',
    sec: 5.5,
    build: 1.6,
    note: '三张白边照片先叠成一摞落下，然后像扑克牌一样向两边「哗」地扇形展开，中间那张略微抬高在最前面；展开后三张各自轻轻浮动。下方是标题和一行小字说明。合集 / 盘点、一次看三个、旅行三连拍、作品集、「这三张你选哪张」',
    params: [P.image('img1', '照片 1'), P.image('img2', '照片 2（中间）'), P.image('img3', '照片 3'), P.text('text', '标题', '这个夏天的三个瞬间'), P.text('sub', '说明', '左滑看更多'), P.num('spread', '展开角度', 13, 0, 30, 1, '°'), PY(0.44), P.accent('#FFFFFF')],
    draw(m) {
      const { c, t } = m
      const u = U(m)
      const z = zone(m)
      const cy = Y(m, 0.44)
      const k0 = m.k(0, 0.45, E.out3)
      if (k0 <= 0) return
      const cw = m.P ? z.W * 0.46 : Math.min(z.W * 0.24, m.h * 0.36)
      const ch = cw * 1.22
      const kf = m.k(0.45, 0.7, E.outBack)
      const sp = (clamp(m.n('spread', 13), -40, 40) * Math.PI) / 180
      const cards = [
        { img: m.s('img1'), d: -1, tone: 25 },
        { img: m.s('img3'), d: 1, tone: 260 },
        { img: m.s('img2'), d: 0, tone: 200 }
      ]
      cards.forEach((cd, i) => {
        const bob = Math.sin(t * 1.4 + i * 1.7) * u * 0.35 * clamp(m.T - 1.2)
        c.save()
        c.translate(z.cx + cd.d * cw * 0.62 * kf, cy - (1 - k0) * m.h * 0.15 + (cd.d === 0 ? -u * 1.6 * kf : u * 0.6 * kf) + bob)
        c.rotate(cd.d * sp * kf + (1 - kf) * (i - 1) * 0.04)
        c.globalAlpha *= k0
        const b = cw * 0.05
        shadowRR(c, -cw / 2, -ch / 2, cw, ch, u * 0.6, '#FAFAF7', u * 2.6, u * 0.8)
        photo(c, cd.img, -cw / 2 + b, -ch / 2 + b, cw - b * 2, ch - b * 2 - cw * 0.12, u * 0.3, cd.tone)
        c.restore()
      })
      const ky = cy + ch * 0.62 + u * 4
      const k1 = m.k(1.0, 0.5, E.out3)
      text(c, m.s('text'), z.cx, ky + (1 - k1) * u * 2, { size: u * (m.P ? 4.4 : 3.9), weight: 900, fam: 'sans', color: m.col('accent', '#FFFFFF'), a: k1, shadow: HALO, blur: u * 1.2, maxW: z.W })
      const k2 = m.k(1.2, 0.5, E.out3)
      if (m.s('sub')) text(c, m.s('sub'), z.cx, ky + u * 4.6, { size: u * 2, weight: 600, fam: 'sans', color: 'rgba(255,255,255,0.8)', a: k2, shadow: HALO, blur: u, maxW: z.W })
    }
  }),
  motion({
    id: 'pic-phone',
    name: '手机样机展示',
    cat: 'pic',
    sec: 6,
    build: 2.0,
    note: '一部写实的手机样机（深色边框、灵动岛、侧键、玻璃反光）从下方斜着升起摆正，屏幕里是你的截图 / 照片并缓慢向上滚动，像有人在刷；两侧各伸出一根引线标注卖点（竖屏时改成上下两枚胶囊）。App / 小程序介绍、网页 / 作品截图展示、教程演示、带货详情页',
    params: [P.image('img', '屏幕截图'), P.text('p1', '卖点 1', '一键生成字幕'), P.text('p2', '卖点 2', '30 秒出片'), PY(0.5), P.accent('#7C9CFF')],
    draw(m) {
      const { c, t } = m
      const acc = m.col('accent', '#7C9CFF')
      const u = U(m)
      const z = zone(m)
      const cy = Y(m, 0.5)
      const k0 = m.k(0, 0.7, E.out3)
      if (k0 <= 0) return
      const PH = m.h * (m.P ? 0.5 : 0.7)
      const PW = PH * 0.49
      const r = PW * 0.16
      c.save()
      c.translate(z.cx, cy + (1 - k0) * m.h * 0.3)
      c.rotate((1 - k0) * 0.25 + Math.sin(t * 0.8) * 0.01)
      c.globalAlpha *= clamp(k0 * 2)
      shadowRR(c, -PW / 2, -PH / 2, PW, PH, r, '#0B0C10', u * 5, u * 2)
      fillRR(c, PW / 2 - u * 0.1, -PH * 0.22, u * 0.5, PH * 0.12, u * 0.25, '#2A2D35')
      fillRR(c, -PW / 2 - u * 0.4, -PH * 0.28, u * 0.5, PH * 0.07, u * 0.25, '#2A2D35')
      fillRR(c, -PW / 2 - u * 0.4, -PH * 0.18, u * 0.5, PH * 0.07, u * 0.25, '#2A2D35')
      strokeRR(c, -PW / 2, -PH / 2, PW, PH, r, '#3A3E48', Math.max(1.5, u * 0.3))
      const b = PW * 0.045
      const sx = -PW / 2 + b
      const sy = -PH / 2 + b
      const sw = PW - b * 2
      const sh = PH - b * 2
      const q = clamp((m.T - 0.8) / 4.5)
      kenburns(c, m.s('img'), sx, sy, sw, sh, r - b, 1.35, 0, lerp(-1, 1, E.io2(q)), 220)
      fillRR(c, -PW * 0.16, sy + PH * 0.018, PW * 0.32, PH * 0.034, PH * 0.017, '#000000')
      c.save()
      rr(c, sx, sy, sw, sh, r - b)
      c.clip()
      c.fillStyle = lin(c, sx, sy, sx + sw, sy + sh, [[0, 'rgba(255,255,255,0.16)'], [0.35, 'rgba(255,255,255,0)'], [1, 'rgba(255,255,255,0)']])
      c.fillRect(sx, sy, sw, sh)
      c.restore()
      fillRR(c, -PW * 0.18, PH / 2 - b - PH * 0.02, PW * 0.36, Math.max(2, PH * 0.006), PH * 0.003, 'rgba(255,255,255,0.7)')
      c.restore()
      const labels = [m.s('p1'), m.s('p2')]
      labels.forEach((lb, i) => {
        if (!lb) return
        const k = m.k(0.9 + i * 0.25, 0.5, E.out3)
        if (k <= 0) return
        const fs = u * (m.P ? 2.4 : 2.1)
        if (m.P) {
          const yy = i === 0 ? cy - PH / 2 - u * 4 : cy + PH / 2 + u * 4
          c.save()
          c.translate(z.cx, yy)
          c.scale(k, k)
          pill(c, lb, 0, 0, { size: fs, bg: i === 0 ? acc : '#FFFFFF', color: i === 0 ? onColor(acc) : INK, weight: 900, align: 'center', h: fs * 2, padX: fs * 0.9 })
          c.restore()
          return
        }
        const side = i === 0 ? -1 : 1
        const ax = z.cx + side * PW * 0.42
        const ay = cy + (i === 0 ? -PH * 0.18 : PH * 0.16)
        const ex = z.cx + side * (PW * 0.5 + u * 9)
        dot(c, ax, ay, u * 0.6, acc)
        c.strokeStyle = rgba('#FFFFFF', 0.85)
        c.lineWidth = Math.max(1.2, u * 0.18)
        c.beginPath()
        c.moveTo(ax, ay)
        c.lineTo(lerp(ax, ex, k), ay)
        c.stroke()
        if (k > 0.6) {
          const ka = (k - 0.6) / 0.4
          const tw = measure(c, lb, { size: fs, weight: 800, fam: 'sans' }) + fs * 1.6
          const bx = side < 0 ? ex - tw : ex
          c.save()
          c.globalAlpha *= ka
          glass(c, bx, ay - fs * 1.1, tw, fs * 2.2, fs * 0.4, { a: 0.6, tint: '#12151C' })
          fillRR(c, side < 0 ? bx + tw - fs * 0.25 : bx, ay - fs * 1.1, fs * 0.25, fs * 2.2, [fs * 0.12, fs * 0.12, fs * 0.12, fs * 0.12], acc)
          text(c, lb, bx + tw / 2, ay + fs * 0.04, { size: fs, weight: 800, fam: 'sans', color: '#FFFFFF' })
          c.restore()
        }
      })
    }
  }),
  motion({
    id: 'pic-compare',
    name: '前后对比滑杆',
    cat: 'pic',
    sec: 6,
    build: 3.0,
    note: '两张图叠在同一个画框里，中间一根白色分割线带圆形拖动把手（左右小箭头），把手自己从右滑到左、再回到中间，左边露出「之前」、右边露出「之后」；两个上角各有一枚毛玻璃标签，画框下方可加一行标题。修图 / 装修 / 改造前后、产品升级、减肥 / 健身对比、调色前后',
    params: [P.image('img1', '之前（左）'), P.image('img2', '之后（右）'), P.text('l1', '左标签', 'BEFORE'), P.text('l2', '右标签', 'AFTER'), P.text('text', '标题', '调色前后对比'), PY(0.46), P.accent('#FFFFFF')],
    draw(m) {
      const { c, T } = m
      const acc = m.col('accent', '#FFFFFF')
      const u = U(m)
      const z = zone(m)
      const cy = Y(m, 0.46)
      const k0 = m.k(0, 0.5, E.out3)
      if (k0 <= 0) return
      const W = m.P ? z.W : Math.min(z.W * 0.8, m.h * 0.62 * 1.6)
      const H = m.P ? W * 1.1 : W / 1.6
      const x0 = z.cx - W / 2
      const y0 = cy - H / 2
      const r = u * 1.5
      let f = 0.5
      if (T < 0.6) f = 0.88
      else if (T < 1.5) f = lerp(0.88, 0.14, E.io3((T - 0.6) / 0.9))
      else if (T < 2.6) f = lerp(0.14, 0.5, E.io3((T - 1.5) / 1.1))
      const dx = x0 + W * f
      c.save()
      c.globalAlpha *= k0
      c.translate(0, (1 - k0) * u * 3)
      shadowRR(c, x0, y0, W, H, r, '#000000', u * 4, u)
      photo(c, m.s('img2'), x0, y0, W, H, r, 35)
      c.save()
      c.beginPath()
      c.rect(x0, y0, dx - x0, H)
      c.clip()
      photo(c, m.s('img1'), x0, y0, W, H, r, 220)
      c.fillStyle = 'rgba(0,0,0,0.12)'
      c.fillRect(x0, y0, W, H)
      c.restore()
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.5)'
      c.shadowBlur = u
      c.fillStyle = acc
      c.fillRect(dx - u * 0.18, y0, u * 0.36, H)
      dot(c, dx, cy, u * 2.6, acc)
      c.restore()
      c.fillStyle = INK
      for (const s of [-1, 1]) {
        c.beginPath()
        c.moveTo(dx + s * u * 1.5, cy)
        c.lineTo(dx + s * u * 0.6, cy - u * 0.8)
        c.lineTo(dx + s * u * 0.6, cy + u * 0.8)
        c.closePath()
        c.fill()
      }
      const fs = u * 1.7
      const lab = (s: string, x: number, al: 'left' | 'right', a: number): void => {
        if (!s) return
        const tw = measure(c, s, { size: fs, weight: 800, fam: 'sans', ls: u * 0.2 }) + fs * 1.6
        const bx = al === 'left' ? x : x - tw
        c.save()
        c.globalAlpha *= a
        glass(c, bx, y0 + u * 1.6, tw, fs * 2, fs, { a: 0.55, tint: '#0E1015' })
        text(c, s, bx + tw / 2, y0 + u * 1.6 + fs, { size: fs, weight: 800, fam: 'sans', color: '#FFFFFF', ls: u * 0.2 })
        c.restore()
      }
      lab(m.s('l1'), x0 + u * 1.6, 'left', clamp((dx - x0 - u * 12) / (u * 6)))
      lab(m.s('l2'), x0 + W - u * 1.6, 'right', clamp((x0 + W - dx - u * 12) / (u * 6)))
      c.restore()
      const kt = m.k(0.5, 0.5, E.out3)
      if (m.s('text') && kt > 0) text(c, m.s('text'), z.cx, y0 + H + u * 4, { size: u * (m.P ? 3.8 : 3.2), weight: 900, fam: 'sans', color: '#FFFFFF', a: kt, shadow: HALO, blur: u * 1.2, maxW: z.W })
    }
  }),
  motion({
    id: 'pic-editorial',
    name: '杂志内页 叠压排版',
    cat: 'pic',
    sec: 6,
    build: 2.0,
    note: '高级杂志内页：大幅照片先缓缓显影，一张米白纸卡从侧面滑进来「压」在照片边缘上（竖屏压在下沿），纸卡上是空心描边的大编号、衬线大标题、强调色细线，正文首字下沉放大成强调色。专题开篇、深度内容、人物故事、品牌故事、读书分享',
    params: [P.image('img', '图片'), P.text('no', '编号', '01'), P.text('text', '标题', '把日子过成\n喜欢的样子'), P.text('body', '正文', '她在三十岁那年辞掉工作，回到小城开了一间只卖手冲的咖啡馆。每天只做四十杯，卖完就关门。'), PY(0.5), P.accent('#C2410C')],
    draw(m) {
      const { c, t } = m
      const acc = m.col('accent', '#C2410C')
      const u = U(m)
      const z = zone(m)
      const cy = Y(m, 0.5)
      const ki = m.k(0, 0.9, E.out2)
      if (ki <= 0) return
      const P1 = m.P
      const IW = P1 ? z.W : Math.min(z.W * 0.58, m.h * 0.7 * 0.85)
      const IH = P1 ? m.h * 0.42 : m.h * 0.7
      const CW = P1 ? z.W * 0.9 : Math.min(z.W * 0.44, u * 40)
      const CH = P1 ? m.h * 0.32 : IH * 0.86
      const total = P1 ? IW : IW + CW * 0.86
      const ix = z.cx - total / 2
      const iy = P1 ? cy - (IH + CH * 0.8) / 2 : cy - IH / 2
      c.save()
      c.globalAlpha *= ki
      shadowRR(c, ix, iy, IW, IH, u * 0.4, '#000000', u * 3, u)
      kenburns(c, m.s('img'), ix, iy, IW, IH, u * 0.4, lerp(1.15, 1.04, ki) + clamp(t / 10) * 0.04, 0, 0, 30)
      c.restore()
      const kc = m.k(0.5, 0.7, E.out4)
      if (kc <= 0) return
      const cx0 = P1 ? z.cx - CW / 2 : ix + IW - CW * 0.14
      const cy0 = P1 ? iy + IH - CH * 0.2 : cy - CH / 2 + IH * 0.08
      c.save()
      c.translate(P1 ? 0 : (1 - kc) * u * 30, P1 ? (1 - kc) * u * 20 : 0)
      c.globalAlpha *= kc
      shadowRR(c, cx0, cy0, CW, CH, u * 0.3, '#F6F1E7', u * 3.5, u * 1.2)
      const pad = u * 3
      let yy = cy0 + pad
      const kt = (i: number): number => m.k(0.9 + i * 0.15, 0.5, E.out3)
      if (m.s('no')) {
        c.save()
        c.globalAlpha *= kt(0)
        setFont(c, u * 6, 900, 'serif')
        c.textAlign = 'left'
        c.textBaseline = 'top'
        c.strokeStyle = acc
        c.lineWidth = Math.max(1, u * 0.15)
        c.strokeText(m.s('no'), cx0 + pad, yy - u * 0.4)
        c.restore()
        yy += u * 6.6
      }
      const lines = m.s('text').split('\n').slice(0, 3)
      const ts = Math.min(u * (P1 ? 4 : 3.8), (CW - pad * 2) / Math.max(1, ...lines.map((l) => Array.from(l).length)))
      lines.forEach((l, i) => text(c, l, cx0 + pad, yy + ts * 0.55 + i * ts * 1.22, { size: ts, weight: 900, fam: 'serif', color: INK, align: 'left', a: kt(1) }))
      yy += lines.length * ts * 1.22 + u * 1.2
      c.fillStyle = acc
      c.fillRect(cx0 + pad, yy, u * 5 * kt(2), Math.max(1.5, u * 0.25))
      yy += u * 2.2
      const body = Array.from(m.s('body'))
      if (body.length) {
        const ds = u * 4.2
        const kb = kt(3)
        text(c, body[0], cx0 + pad + ds * 0.5, yy + ds * 0.52, { size: ds, weight: 900, fam: 'serif', color: acc, a: kb })
        const bs = u * 1.8
        const rest = body.slice(1).join('')
        // 首字下沉：前两行让出首字的宽度，后面的行用整宽
        setFont(c, bs, 500, 'serif')
        const head = wrap(c, rest, CW - pad * 2 - ds * 1.1).slice(0, 2)
        const used = head.reduce((a, l) => a + Array.from(l).length, 0)
        head.forEach((l, i) => text(c, l, cx0 + pad + ds * 1.1, yy + bs * 0.75 + i * bs * 1.65, { size: bs, weight: 500, fam: 'serif', color: '#3A3631', align: 'left', a: kb }))
        const tail = Array.from(rest).slice(used).join('').trimStart()
        if (tail) para(c, tail, cx0 + pad, yy + bs * 0.75 + bs * 1.65 * 2, { size: bs, weight: 500, fam: 'serif', maxW: CW - pad * 2, lh: 1.65, lines: P1 ? 2 : 3, color: '#3A3631', align: 'left', a: kb })
      }
      c.restore()
    }
  }),
  motion({
    id: 'pic-mosaic',
    name: '九宫格拼图',
    cat: 'pic',
    sec: 5.5,
    build: 2.0,
    note: '一张照片被切成 3×3 九块，按对角线顺序一块块翻转着拼上来，缝隙一开始比较宽、拼齐后慢慢收拢成一整张；最后底部滑出一条强调色标题条压在图上。朋友圈九宫格感、作品集封面、揭晓一张大图、相册开场',
    params: [P.image('img', '图片'), P.text('text', '标题', '我的 2026 · 年度九宫格'), P.num('grid', '格数', 3, 2, 5, 1), PY(0.46), P.accent('#FF5C5C')],
    draw(m) {
      const { c } = m
      const acc = m.col('accent', '#FF5C5C')
      const u = U(m)
      const z = zone(m)
      const cy = Y(m, 0.46)
      const N = Math.round(clamp(m.n('grid', 3), 2, 6))
      const S = Math.min(z.W * (m.P ? 1 : 0.6), m.h * (m.P ? 0.5 : 0.72))
      const x0 = z.cx - S / 2
      const y0 = cy - S / 2
      const kg = m.k(1.3, 0.6, E.io2)
      const gap = lerp(u * 0.9, u * 0.25, kg)
      const cs = (S - gap * (N - 1)) / N
      for (let r = 0; r < N; r++) {
        for (let q = 0; q < N; q++) {
          const d = r + q
          const k = m.k(0.1 + d * 0.13 + hash(r * N + q, 3) * 0.05, 0.45, E.outBack)
          if (k <= 0) continue
          const tx = x0 + q * (cs + gap)
          const ty = y0 + r * (cs + gap)
          c.save()
          c.translate(tx + cs / 2, ty + cs / 2)
          c.scale(Math.max(0.01, k), 1)
          c.translate(-(tx + cs / 2), -(ty + cs / 2))
          c.save()
          c.shadowColor = 'rgba(0,0,0,0.4)'
          c.shadowBlur = u * 1.2
          fillRR(c, tx, ty, cs, cs, u * 0.5, '#000000')
          c.restore()
          c.save()
          rr(c, tx, ty, cs, cs, u * 0.5)
          c.clip()
          photo(c, m.s('img'), x0 + q * gap, y0 + r * gap, N * cs, N * cs, 0, 195)
          if (k < 1) {
            c.fillStyle = `rgba(255,255,255,${0.35 * (1 - clamp(k))})`
            c.fillRect(tx, ty, cs, cs)
          }
          c.restore()
          c.restore()
        }
      }
      const kt = m.k(1.6, 0.5, E.out3)
      if (kt > 0 && m.s('text')) {
        const fs = u * (m.P ? 2.8 : 2.4)
        const bw = Math.min(S * 0.9, measure(c, m.s('text'), { size: fs, weight: 900, fam: 'sans' }) + fs * 2.4)
        const by = y0 + S - fs * 2.2
        c.save()
        c.beginPath()
        c.rect(z.cx - bw / 2, by - fs, bw * kt, fs * 2.4)
        c.clip()
        shadowRR(c, z.cx - bw / 2, by - fs * 0.2, bw, fs * 2, fs * 0.3, acc, u * 1.5, u * 0.4)
        text(c, m.s('text'), z.cx, by + fs * 0.84, { size: fs, weight: 900, fam: 'sans', color: onColor(acc), maxW: bw - fs })
        c.restore()
      }
    }
  }),
  motion({
    id: 'pic-cinema',
    name: '电影画幅 字幕',
    cat: 'pic',
    sec: 6,
    build: 1.4,
    note: '上下两条黑边从画框外收进来，把照片压成 2.39:1 的宽银幕画幅，画面缓慢横移；上边黑条里是片名小字和「SCENE 12」，下边黑条里是中英双语对白字幕（中文大、英文小），像截了一帧电影。情绪大片感、旅拍、回忆、台词名场面、「人生就像一部电影」',
    params: [P.image('img', '图片'), P.text('text', '中文字幕', '有些路，只能一个人走。'), P.text('en', '英文字幕', 'Some roads you have to walk alone.'), P.text('film', '片名', 'THE LONG ROAD'), P.text('scene', '场次', 'SCENE 12'), PY(0.47), P.accent('#FFE08A')],
    draw(m) {
      const { c, t } = m
      const acc = m.col('accent', '#FFE08A')
      const u = U(m)
      const z = zone(m)
      const cy = Y(m, 0.47)
      const k0 = m.k(0, 0.5, E.out3)
      if (k0 <= 0) return
      const W = m.P ? m.w : Math.min(m.w * 0.86, z.W)
      const IH = W / 2.39
      const BH = m.P ? u * 9 : u * 7.5
      const x0 = z.cx - W / 2
      const kb = m.k(0.2, 0.7, E.io3)
      c.save()
      c.globalAlpha *= k0
      kenburns(c, m.s('img'), x0, cy - IH / 2 - BH, W, IH + BH * 2, 0, 1.12, lerp(-1, 1, clamp(t / Math.max(2, m.D))), 0, 210)
      c.fillStyle = '#050506'
      c.fillRect(x0, cy - IH / 2 - BH, W, BH + (1 - kb) * IH * 0.12)
      c.fillRect(x0, cy + IH / 2 - (1 - kb) * IH * 0.12, W, BH + (1 - kb) * IH * 0.12)
      c.restore()
      const kt = m.k(0.8, 0.5, E.out3)
      if (kt <= 0) return
      const pad = m.P ? z.L : x0 + u * 2.5
      const ty = cy - IH / 2 - BH / 2
      text(c, m.s('film'), pad, ty, { size: u * 1.5, weight: 700, fam: 'sans', color: 'rgba(255,255,255,0.7)', align: 'left', ls: u * 0.45, a: kt })
      text(c, m.s('scene'), m.P ? z.R : x0 + W - u * 2.5, ty, { size: u * 1.5, weight: 700, fam: 'mono', color: rgba(acc, 0.85), align: 'right', ls: u * 0.2, a: kt })
      const by = cy + IH / 2 + BH / 2
      const zh = m.s('en') ? u * (m.P ? 2.5 : 2.6) : u * 2.8
      text(c, m.s('text'), z.cx, by - (m.s('en') ? zh * 0.45 : 0), { size: zh, weight: 600, fam: 'sans', color: '#FFFFFF', a: kt, maxW: W - u * 4 })
      if (m.s('en')) text(c, m.s('en'), z.cx, by + zh * 0.75, { size: zh * 0.55, weight: 500, fam: 'serif', color: rgba(acc, 0.9), a: kt, italic: true, maxW: W - u * 4 })
    }
  }),
  motion({
    id: 'pic-torn',
    name: '撕纸揭图',
    cat: 'pic',
    sec: 5.5,
    build: 1.8,
    note: '画框先被一张米白色的牛皮纸盖着，「嘶啦」一下上半张纸被撕走（带着旋转飞出画面），露出下面的照片，留下的下半截纸边是毛糙的撕口和纤维，上面手写着一句话；撕开的瞬间画面轻轻一震。揭晓 / 开箱、旧物回忆、手作 / 文艺 vlog、「猜猜这是哪」',
    params: [P.image('img', '图片'), P.text('text', '手写字', '猜猜这是哪里？'), P.num('tear', '撕口高度', 72, 50, 90, 1, '%'), PY(0.47), P.color('paper', '纸色', '#EFE6D6'), P.accent('#B45309')],
    draw(m) {
      const { c, T } = m
      const paperC = m.col('paper', '#EFE6D6')
      const acc = m.col('accent', '#B45309')
      const u = U(m)
      const z = zone(m)
      const cy = Y(m, 0.47)
      const k0 = m.k(0, 0.4, E.out3)
      if (k0 <= 0) return
      const W = m.P ? z.W : Math.min(z.W * 0.72, m.h * 0.68 * 1.4)
      const H = m.P ? W * 1.25 : W / 1.4
      const x0 = z.cx - W / 2
      const y0 = cy - H / 2
      const tearY = y0 + H * clamp(m.n('tear', 72) / 100, 0.3, 0.95)
      const kt = m.k(0.55, 0.7, E.in2)
      const shake = T > 0.55 && T < 0.85 ? Math.sin(T * 90) * u * 0.3 * (1 - (T - 0.55) / 0.3) : 0
      const N = 22
      const edge: Array<[number, number]> = []
      for (let i = 0; i <= N; i++) edge.push([x0 + (W * i) / N, tearY + (hash(i, 5) - 0.5) * u * 2.2 + Math.sin(i * 0.9) * u * 0.8])
      c.save()
      c.globalAlpha *= k0
      c.translate(shake, 0)
      shadowRR(c, x0, y0, W, H, u * 0.6, '#000000', u * 3, u)
      c.save()
      rr(c, x0, y0, W, H, u * 0.6)
      c.clip()
      photo(c, m.s('img'), x0, y0, W, H, 0, 160)
      // 下半截纸
      const paperPath = (top: boolean): void => {
        c.beginPath()
        if (top) {
          c.moveTo(x0, y0)
          c.lineTo(x0 + W, y0)
          for (let i = N; i >= 0; i--) c.lineTo(edge[i][0], edge[i][1])
        } else {
          c.moveTo(x0, y0 + H)
          c.lineTo(x0 + W, y0 + H)
          for (let i = N; i >= 0; i--) c.lineTo(edge[i][0], edge[i][1] + u * 0.5)
        }
        c.closePath()
      }
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.35)'
      c.shadowBlur = u * 1.2
      c.shadowOffsetY = -u * 0.3
      paperPath(false)
      c.fillStyle = paperC
      c.fill()
      c.restore()
      // 撕口白纤维
      c.strokeStyle = 'rgba(255,255,255,0.85)'
      c.lineWidth = Math.max(1, u * 0.35)
      c.beginPath()
      edge.forEach(([x, y], i) => (i ? c.lineTo(x, y + u * 0.6) : c.moveTo(x, y + u * 0.6)))
      c.stroke()
      c.strokeStyle = 'rgba(120,100,70,0.18)'
      c.lineWidth = Math.max(1, u * 0.1)
      for (let i = 0; i < 14; i++) {
        const fx = x0 + hash(i, 21) * W
        const fy = tearY + u * 2 + hash(i, 22) * (y0 + H - tearY - u * 3)
        c.beginPath()
        c.moveTo(fx, fy)
        c.lineTo(fx + u * (1 + hash(i, 23) * 3), fy + (hash(i, 24) - 0.5) * u)
        c.stroke()
      }
      c.restore()
      // 上半张纸飞走
      if (kt < 1) {
        c.save()
        c.translate(x0 + W, y0)
        c.rotate(-kt * 0.9)
        c.translate(-(x0 + W) + kt * W * 0.5, -kt * H * 0.9)
        c.globalAlpha *= 1 - kt * 0.6
        c.save()
        c.shadowColor = 'rgba(0,0,0,0.4)'
        c.shadowBlur = u * 2 * kt
        c.shadowOffsetY = u * kt
        paperPath(true)
        c.fillStyle = mixColor(paperC, '#FFFFFF', 0.08)
        c.fill()
        c.restore()
        c.restore()
      }
      const kw = m.k(1.1, 0.6, E.out3)
      if (kw > 0 && m.s('text')) {
        const fs = Math.min(u * (m.P ? 3.6 : 3.6), (y0 + H - tearY) * 0.45)
        c.save()
        c.beginPath()
        c.rect(x0, y0, W * kw, H)
        c.clip()
        text(c, m.s('text'), z.cx, (tearY + y0 + H) / 2 + u * 0.6, { size: fs, weight: 700, fam: 'hand', color: acc, maxW: W - u * 4 })
        c.restore()
      }
      c.restore()
    }
  })
  // A-NEXT
]


const PIC_B: MotionAssetDef[] = [
  motion({
    id: 'pic-sticker',
    name: '贴纸照片 手绘批注',
    cat: 'pic',
    sec: 5,
    build: 1.6,
    note: '照片变成一张带粗白边的贴纸，歪着「啪」地弹贴到画面上（弹簧回弹），右下角一个卷起来的纸角；旁边用手写体写一句批注，一根手绘箭头弯弯地指向贴纸。可选圆角方形 / 圆形。好物推荐、宠物 / 人物出镜、「这是我家的猫」、手帐 vlog、表情包感',
    params: [P.image('img', '图片'), P.text('text', '手写批注', '本喵今日份\n营业照'), P.pick('shape', '形状', 'rect', [
      ['rect', '圆角方形'],
      ['circle', '圆形']
    ]), P.num('tilt', '倾斜角度', -6, -25, 25, 1, '°'), PY(0.46), P.accent('#FFE45C')],
    draw(m) {
      const { c } = m
      const acc = m.col('accent', '#FFE45C')
      const u = U(m)
      const z = zone(m)
      const cy = Y(m, 0.46)
      if (m.T <= 0) return
      const sp = spring(m.T, 13, 0.36)
      const S = Math.min(m.h * (m.P ? 0.34 : 0.5), z.W * (m.P ? 0.62 : 0.36))
      const circ = m.s('shape', 'rect') === 'circle'
      const sx = m.P ? z.cx : z.cx - S * 0.45
      const sy = m.P ? cy - S * 0.2 : cy
      const b = S * 0.055
      c.save()
      c.translate(sx, sy)
      c.rotate(((m.n('tilt', -6) * Math.PI) / 180) * sp + (1 - sp) * -0.5)
      c.scale(sp, sp)
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.45)'
      c.shadowBlur = u * 2.4
      c.shadowOffsetY = u * 0.9
      if (circ) dot(c, 0, 0, S / 2, '#FFFFFF')
      else fillRR(c, -S / 2, -S / 2, S, S, S * 0.12, '#FFFFFF')
      c.restore()
      if (circ) photoCircle(c, m.s('img'), 0, 0, S / 2 - b, 30)
      else {
        photo(c, m.s('img'), -S / 2 + b, -S / 2 + b, S - b * 2, S - b * 2, S * 0.09, 30)
        // 卷角
        const cc = S * 0.16
        c.fillStyle = lin(c, S / 2 - cc, S / 2 - cc, S / 2, S / 2, ['#D9D9D9', '#FFFFFF', '#BFBFBF'])
        c.beginPath()
        c.moveTo(S / 2 - cc, S / 2)
        c.quadraticCurveTo(S / 2 - cc * 0.9, S / 2 - cc * 0.9, S / 2, S / 2 - cc)
        c.lineTo(S / 2 - cc * 0.25, S / 2 - cc * 0.25)
        c.closePath()
        c.fill()
      }
      c.restore()
      const kt = m.k(0.7, 0.6, E.out3)
      if (kt <= 0 || !m.s('text')) return
      const lines = m.s('text').split('\n').slice(0, 3)
      const fs = u * (m.P ? 3.6 : 3.4)
      const tx = m.P ? z.cx : sx + S * 0.62 + u * 4
      const ty = m.P ? sy + S * 0.62 + u * 9 : cy - S * 0.22
      c.save()
      c.beginPath()
      c.rect(m.P ? 0 : tx - u * 2, ty - fs * 2, (m.P ? m.w : z.R - tx + u * 4) * kt, fs * (lines.length * 1.4 + 3))
      c.clip()
      lines.forEach((l, i) =>
        text(c, l, tx, ty + i * fs * 1.35, { size: fs, weight: 700, fam: 'hand', color: '#FFFFFF', align: m.P ? 'center' : 'left', stroke: INK, sw: fs * 0.16, shadow: 'rgba(0,0,0,0.4)', blur: fs * 0.2 })
      )
      c.restore()
      const ka = m.k(1.1, 0.5, E.out3)
      if (ka > 0) {
        c.save()
        c.shadowColor = 'rgba(0,0,0,0.5)'
        c.shadowBlur = u * 0.6
        if (m.P) scribbleArrow(c, z.cx + u * 10, ty - fs * 0.9, sx + S * 0.25, sy + S * 0.5 + u, -0.4, ka, acc, Math.max(2, u * 0.45))
        else scribbleArrow(c, tx - u * 1, ty + lines.length * fs * 1.35, sx + S * 0.52, sy + S * 0.2, 0.45, ka, acc, Math.max(2, u * 0.45))
        c.restore()
      }
    }
  }),
  motion({
    id: 'pic-browser',
    name: '浏览器窗口',
    cat: 'pic',
    sec: 6,
    build: 2.4,
    note: '一个干净的浏览器窗口弹出来：左上角红黄绿三个圆点，地址栏里带小锁图标的网址一个字一个字打出来，页面区域是你的截图并缓慢往下滚；随后一只鼠标指针从右下滑进来、在页面上点一下荡开涟漪。网站 / 作品集 / 文章截图、教程演示、「去官网看看」、工具推荐',
    params: [P.image('img', '网页截图'), P.text('url', '网址', 'www.example.com/guide'), P.text('title', '标签页标题', '新手完全指南'), P.flag('cursor', '鼠标点击', true), PY(0.48), P.accent('#3B82F6')],
    draw(m) {
      const { c, T } = m
      const acc = m.col('accent', '#3B82F6')
      const u = U(m)
      const z = zone(m)
      const cy = Y(m, 0.48)
      const k0 = m.k(0, 0.45, E.outBack)
      if (k0 <= 0) return
      const W = m.P ? z.W : Math.min(z.W * 0.8, m.h * 0.72 * 1.5)
      const H = m.P ? W * 1.3 : W / 1.55
      const x0 = z.cx - W / 2
      const y0 = cy - H / 2
      const bar = u * 5.2
      const r = u * 1.2
      c.save()
      c.translate(z.cx, cy)
      c.scale(lerp(0.85, 1, k0), lerp(0.85, 1, k0))
      c.translate(-z.cx, -cy)
      c.globalAlpha *= clamp(k0 * 2)
      shadowRR(c, x0, y0, W, H, r, '#F3F4F6', u * 4, u * 1.4)
      fillRR(c, x0, y0, W, bar, [r, r, 0, 0], '#E5E7EB')
        ;['#FF5F57', '#FEBC2E', '#28C840'].forEach((col, i) => dot(c, x0 + u * 2.2 + i * u * 2, y0 + bar / 2, u * 0.65, col))
      const tabW = Math.min(W * 0.3, u * 18)
      fillRR(c, x0 + u * 8.4, y0 + u * 1.1, tabW, bar - u * 1.1, [u * 0.8, u * 0.8, 0, 0], '#F9FAFB')
      text(c, m.s('title'), x0 + u * 9.6, y0 + bar / 2 + u * 0.5, { size: u * 1.35, weight: 600, fam: 'sans', color: '#374151', align: 'left', maxW: tabW - u * 2.4 })
      const ux = x0 + u * 8.4 + tabW + u * 1.2
      const uw = x0 + W - u * 1.6 - ux
      fillRR(c, ux, y0 + u * 1.3, uw, bar - u * 2.6, (bar - u * 2.6) / 2, '#FFFFFF')
      icon(c, 'lock', ux + u * 1.4, y0 + bar / 2, u * 1.3, '#6B7280', { lw: 2 })
      const url = Array.from(m.s('url'))
      const shown = url.slice(0, Math.floor(clamp((T - 0.4) / 0.9) * url.length)).join('')
      text(c, shown, ux + u * 2.7, y0 + bar / 2, { size: u * 1.35, weight: 500, fam: 'sans', color: '#111827', align: 'left', maxW: uw - u * 3.4 })
      const q = clamp((T - 1.2) / 4)
      kenburns(c, m.s('img'), x0, y0 + bar, W, H - bar, [0, 0, r, r], 1.3, 0, lerp(-1, 0.6, E.io2(q)), 215)
      c.restore()
      if (!m.b('cursor', true)) return
      const kc = m.k(1.4, 0.8, E.io3)
      if (kc <= 0) return
      const tx = x0 + W * 0.62
      const ty = y0 + H * 0.6
      const px = lerp(x0 + W + u * 8, tx, kc)
      const py = lerp(y0 + H + u * 6, ty, kc)
      const tc = T - 2.25
      if (tc > 0 && tc < 0.7) {
        c.strokeStyle = rgba(acc, 1 - tc / 0.7)
        c.lineWidth = Math.max(2, u * 0.3)
        c.beginPath()
        c.arc(tx, ty, u * (0.8 + (tc / 0.7) * 4), 0, Math.PI * 2)
        c.stroke()
      }
      const press = tc > 0 && tc < 0.15 ? 0.85 : 1
      c.save()
      c.translate(px, py)
      c.scale(press, press)
      const s = u * 3
      c.beginPath()
      c.moveTo(0, 0)
      c.lineTo(0, s)
      c.lineTo(s * 0.27, s * 0.76)
      c.lineTo(s * 0.45, s * 1.15)
      c.lineTo(s * 0.6, s * 1.08)
      c.lineTo(s * 0.42, s * 0.7)
      c.lineTo(s * 0.75, s * 0.7)
      c.closePath()
      c.shadowColor = 'rgba(0,0,0,0.4)'
      c.shadowBlur = u * 0.8
      c.fillStyle = '#111111'
      c.fill()
      c.shadowColor = 'rgba(0,0,0,0)'
      c.strokeStyle = '#FFFFFF'
      c.lineWidth = Math.max(1.5, u * 0.22)
      c.lineJoin = 'round'
      c.stroke()
      c.restore()
    }
  }),
  motion({
    id: 'pic-news-photo',
    name: '新闻配图 图注',
    cat: 'pic',
    sec: 6,
    build: 1.4,
    note: '新闻网站式的配图：照片从下方滑入，左上角一枚红底白字的「现场」标签带呼吸红点，照片下沿接一条白色图注栏——左侧红色竖条 + 加粗图注、右侧灰色小字「图源」，图注栏从左往右擦出。新闻 / 时事解读、事件现场、资料图、纪实内容、「据报道」',
    params: [P.image('img', '图片'), P.text('tag', '角标', '现场'), P.text('text', '图注', '9 月 28 日，市民在新开通的滨江步道上散步'), P.text('credit', '图源', '图源：本台记者 摄'), PY(0.46), P.accent('#E11D2E')],
    draw(m) {
      const { c, t } = m
      const acc = m.col('accent', '#E11D2E')
      const u = U(m)
      const z = zone(m)
      const cy = Y(m, 0.46)
      const k0 = m.k(0, 0.55, E.out3)
      if (k0 <= 0) return
      const W = m.P ? z.W : Math.min(z.W * 0.74, m.h * 0.6 * 1.6)
      const IH = m.P ? W * 0.9 : W / 1.7
      const cap = u * (m.P ? 6.4 : 5.6)
      const H = IH + cap
      const x0 = z.cx - W / 2
      const y0 = cy - H / 2
      c.save()
      c.globalAlpha *= k0
      c.translate(0, (1 - k0) * u * 6)
      shadowRR(c, x0, y0, W, H, u * 0.4, '#FFFFFF', u * 3, u)
      kenburns(c, m.s('img'), x0, y0, W, IH, [u * 0.4, u * 0.4, 0, 0], 1.08, 0, 0, 205)
      c.restore()
      const kt = m.k(0.4, 0.4, E.outBack)
      if (kt > 0 && m.s('tag')) {
        const fs = u * 1.7
        const tw = measure(c, m.s('tag'), { size: fs, weight: 900, fam: 'sans' }) + fs * 2.6
        c.save()
        c.translate(x0 + u * 1.8, y0 + u * 1.8)
        c.scale(kt, kt)
        fillRR(c, 0, 0, tw, fs * 2, u * 0.3, acc)
        dot(c, fs * 0.9, fs, fs * 0.28, rgba('#FFFFFF', 0.5 + 0.5 * Math.sin(t * 5)))
        text(c, m.s('tag'), fs * 1.6, fs * 1.04, { size: fs, weight: 900, fam: 'sans', color: '#FFFFFF', align: 'left' })
        c.restore()
      }
      const kc = m.k(0.6, 0.6, E.io3)
      if (kc <= 0) return
      c.save()
      c.beginPath()
      c.rect(x0, y0 + IH, W * kc, cap)
      c.clip()
      fillRR(c, x0 + u * 1.8, y0 + IH + cap * 0.25, u * 0.45, cap * 0.5, u * 0.2, acc)
      const credit = m.s('credit')
      const cw = credit ? measure(c, credit, { size: u * 1.35, weight: 500, fam: 'sans' }) + u * 2 : 0
      text(c, m.s('text'), x0 + u * 3.2, y0 + IH + cap / 2, { size: u * (m.P ? 2.1 : 1.9), weight: 800, fam: 'sans', color: INK, align: 'left', maxW: W - u * 5 - cw })
      if (credit) text(c, credit, x0 + W - u * 1.6, y0 + IH + cap / 2, { size: u * 1.35, weight: 500, fam: 'sans', color: '#8A8F98', align: 'right' })
      c.restore()
    }
  }),
  motion({
    id: 'pic-poster-hero',
    name: '人物海报',
    cat: 'pic',
    sec: 6,
    build: 1.8,
    note: '运动品牌 / 电影海报式的人物登场：身后一行巨大的空心描边英文名缓缓横移，一块强调色色块错位垫在后面，竖版人像照片从下往上「升」起压在最前，底部是粗体名字、一行身份小字和编号。嘉宾 / 选手 / 角色介绍、团队成员、人物专访开场、「本期主角」',
    params: [P.image('img', '人像'), P.text('big', '背景大字', 'CHAMPION'), P.text('text', '名字', '林一舟'), P.text('role', '身份', '马拉松 · 全国冠军'), P.text('no', '编号', 'No.07'), PY(0.47), P.accent('#FF4D2E')],
    draw(m) {
      const { c, t } = m
      const acc = m.col('accent', '#FF4D2E')
      const u = U(m)
      const z = zone(m)
      const cy = Y(m, 0.47)
      const kb = m.k(0, 0.8, E.out3)
      if (kb <= 0) return
      const IH = m.h * (m.P ? 0.46 : 0.66)
      const IW = IH * 0.72
      const big = m.s('big')
      if (big) {
        const bs = IH * 0.36
        setFont(c, bs, 900, 'impact')
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.strokeStyle = rgba('#FFFFFF', 0.55 * kb)
        c.lineWidth = Math.max(1.5, u * 0.18)
        c.lineJoin = 'round'
        const drift = (t * u * 1.2) % (u * 40)
        c.strokeText(big, z.cx + u * 6 - drift * 0.3 + (1 - kb) * u * 20, cy - IH * 0.16)
      }
      const kc = m.k(0.2, 0.6, E.out3)
      const ix = z.cx - IW / 2
      const iy = cy - IH / 2
      if (kc > 0) {
        c.save()
        c.globalAlpha *= kc
        fillRR(c, ix + u * 2.4 * kc, iy + u * 2.4 * kc, IW, IH, u * 0.4, acc)
        c.restore()
      }
      const ki = m.k(0.35, 0.8, E.out4)
      if (ki > 0) {
        c.save()
        c.beginPath()
        c.rect(ix - u * 4, iy - u * 4, IW + u * 8, IH * ki + u * 4)
        c.clip()
        shadowRR(c, ix, iy + (1 - ki) * IH * 0.3, IW, IH, u * 0.4, '#000000', u * 3, u)
        kenburns(c, m.s('img'), ix, iy + (1 - ki) * IH * 0.3, IW, IH, u * 0.4, 1.06, 0, -0.3, 15)
        c.restore()
        c.save()
        rr(c, ix, iy, IW, IH, u * 0.4)
        c.clip()
        c.fillStyle = lin(c, 0, iy + IH * 0.55, 0, iy + IH, ['rgba(0,0,0,0)', 'rgba(0,0,0,0.85)'])
        c.fillRect(ix, iy + IH * 0.55, IW, IH * 0.45)
        c.restore()
      }
      const kt = m.k(0.9, 0.5, E.out3)
      if (kt <= 0) return
      const pad = u * 2.2
      const ns = Math.min(u * (m.P ? 5.4 : 5), (IW - pad * 2) / Math.max(1, Array.from(m.s('text')).length) * 1.05)
      text(c, m.s('text'), ix + pad, iy + IH - pad - u * 3.4 - ns * 0.5 + (1 - kt) * u * 2, { size: ns, weight: 900, fam: 'sans', color: '#FFFFFF', align: 'left', a: kt })
      fillRR(c, ix + pad, iy + IH - pad - u * 2.6, u * 3 * kt, Math.max(2, u * 0.35), u * 0.1, acc)
      text(c, m.s('role'), ix + pad, iy + IH - pad - u * 0.6, { size: u * 1.6, weight: 700, fam: 'sans', color: 'rgba(255,255,255,0.85)', align: 'left', a: kt, maxW: IW - pad * 2 - u * 6 })
      if (m.s('no')) text(c, m.s('no'), ix + IW - pad, iy + pad + u * 1.2, { size: u * 2, weight: 900, fam: 'impact', color: '#FFFFFF', align: 'right', a: kt, shadow: HALO, blur: u })
    }
  }),
  motion({
    id: 'pic-pin-photo',
    name: '地图钉照片',
    cat: 'pic',
    sec: 5,
    build: 1.6,
    note: '一枚水滴形的地图钉从天上掉下来「扎」在地面上（弹两下，地上的影子跟着缩放），钉头里是圆形照片，钉落地后地面荡开两圈定位波纹；旁边滑出一张白色地点卡：地名、一行小字和评分星。探店打卡、旅行目的地、「我们今天在这」、城市 / 景点介绍',
    params: [P.image('img', '照片'), P.text('text', '地名', '鼓浪屿 · 龙头路'), P.text('sub', '说明', '步行 5 分钟到轮渡码头'), P.num('rate', '评分', 4.8, 0, 5, 0.1), PY(0.5), P.accent('#EF4444')],
    draw(m) {
      const { c, T } = m
      const acc = m.col('accent', '#EF4444')
      const u = U(m)
      const z = zone(m)
      const R = u * (m.P ? 8.5 : 9)
      const cardW = Math.min(z.W * (m.P ? 0.9 : 0.4), u * 34)
      const px = m.P ? z.cx : z.cx - cardW * 0.42
      const gy = Y(m, 0.5) + (m.P ? -u * 4 : R * 1.2)
      if (T <= 0) return
      const H0 = m.h * 0.5
      const tf = T * 2.4
      const fallK = clamp(tf)
      let hgt = H0 * (1 - fallK * fallK)
      if (tf > 1) hgt = Math.abs(Math.sin((tf - 1) * 5)) * R * 0.5 * Math.exp(-(tf - 1) * 2.6)
      const ha = clamp(1 - hgt / H0)
      c.fillStyle = `rgba(0,0,0,${0.35 * ha})`
      c.beginPath()
      c.ellipse(px, gy, R * 0.55 * (0.4 + 0.6 * ha), R * 0.16, 0, 0, Math.PI * 2)
      c.fill()
      if (T > 0.45) {
        for (let i = 0; i < 2; i++) {
          const q = ((T - 0.45) * 0.6 + i * 0.5) % 1
          c.strokeStyle = rgba(acc, (1 - q) * 0.8)
          c.lineWidth = Math.max(1.5, u * 0.3)
          c.beginPath()
          c.ellipse(px, gy, R * (0.6 + q * 1.6), R * (0.18 + q * 0.48), 0, 0, Math.PI * 2)
          c.stroke()
        }
      }
      const tipY = gy - hgt
      const hc = tipY - R * 2.1
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.45)'
      c.shadowBlur = u * 2
      c.shadowOffsetY = u * 0.6
      c.beginPath()
      c.moveTo(px, tipY)
      c.bezierCurveTo(px - R * 0.35, tipY - R * 0.6, px - R * 1.15, hc + R * 0.6, px - R * 1.15, hc)
      c.arc(px, hc, R * 1.15, Math.PI, 0)
      c.bezierCurveTo(px + R * 1.15, hc + R * 0.6, px + R * 0.35, tipY - R * 0.6, px, tipY)
      c.closePath()
      c.fillStyle = lin(c, px - R, hc - R, px + R, tipY, [mixColor(acc, '#FFFFFF', 0.2), acc, mixColor(acc, '#000000', 0.25)])
      c.fill()
      c.restore()
      dot(c, px, hc, R * 0.92, '#FFFFFF')
      photoCircle(c, m.s('img'), px, hc, R * 0.84, 145)
      const kc = m.k(0.8, 0.55, E.out3)
      if (kc <= 0) return
      const fs = u * (m.P ? 2.8 : 2.6)
      const CH = fs * 5.6
      const cx0 = m.P ? z.cx - cardW / 2 : px + R * 1.8
      const cy0 = m.P ? gy + R * 0.9 : hc - CH / 2
      c.save()
      c.globalAlpha *= kc
      c.translate(m.P ? 0 : (1 - kc) * -u * 6, m.P ? (1 - kc) * u * 4 : 0)
      shadowRR(c, cx0, cy0, cardW, CH, u * 1.2, '#FFFFFF', u * 3, u)
      const pad = u * 2.2
      text(c, m.s('text'), cx0 + pad, cy0 + fs * 1.3, { size: fs, weight: 900, fam: 'sans', color: INK, align: 'left', maxW: cardW - pad * 2 })
      text(c, m.s('sub'), cx0 + pad, cy0 + fs * 2.9, { size: fs * 0.62, weight: 500, fam: 'sans', color: '#6B7280', align: 'left', maxW: cardW - pad * 2 })
      const rate = clamp(m.n('rate', 4.8), 0, 5)
      for (let i = 0; i < 5; i++) {
        const sx = cx0 + pad + fs * 0.42 + i * fs * 0.95
        const sy = cy0 + fs * 4.4
        const fill = clamp(rate - i)
        icon(c, 'star', sx, sy, fs * 0.82, '#E5E7EB', { fill: true })
        if (fill > 0) {
          c.save()
          c.beginPath()
          c.rect(sx - fs * 0.45, sy - fs * 0.5, fs * 0.9 * fill, fs)
          c.clip()
          icon(c, 'star', sx, sy, fs * 0.82, '#F59E0B', { fill: true })
          c.restore()
        }
      }
      text(c, rate.toFixed(1), cx0 + pad + fs * 5.1, cy0 + fs * 4.42, { size: fs * 0.72, weight: 900, fam: 'num', color: INK, align: 'left' })
      c.restore()
    }
  }),
  motion({
    id: 'pic-product',
    name: '产品展示台',
    cat: 'pic',
    sec: 6,
    build: 2.0,
    note: '发布会式的产品展示：一束聚光从上方打下来，照在一个圆柱形展台上，产品图放在圆角卡里悬浮在展台上方、上下轻轻漂浮，展台顶面映出一圈光；旁边依次弹出价格牌（划线原价 + 强调色现价）和三条带勾的卖点。带货、新品发布、好物推荐、开箱',
    params: [P.image('img', '产品图'), P.text('text', '产品名', '云朵降噪耳机'), P.text('price', '现价', '¥399'), P.text('old', '原价', '¥599'), P.text('pts', '卖点（| 分隔）', '主动降噪 45dB|续航 36 小时|佩戴轻至 4.8g'), PY(0.5), P.accent('#22D3EE')],
    draw(m) {
      const { c, t } = m
      const acc = m.col('accent', '#22D3EE')
      const u = U(m)
      const z = zone(m)
      const cy = Y(m, 0.5) - (m.P ? m.h * 0.1 : 0)
      const k0 = m.k(0, 0.6, E.out3)
      if (k0 <= 0) return
      const S = Math.min(m.h * (m.P ? 0.22 : 0.4), z.W * (m.P ? 0.5 : 0.3))
      const px = m.P ? z.cx : z.cx - z.W * 0.2
      const topY = cy + S * 0.55
      const RW = S * 0.85
      const RH = RW * 0.22
      // 聚光
      c.save()
      c.globalCompositeOperation = 'lighter'
      c.globalAlpha *= k0
      c.fillStyle = lin(c, 0, cy - S * 1.4, 0, topY, ['rgba(255,255,255,0)', rgba(acc, 0.16)])
      c.beginPath()
      c.moveTo(px - S * 0.18, cy - S * 1.4)
      c.lineTo(px + S * 0.18, cy - S * 1.4)
      c.lineTo(px + RW, topY)
      c.lineTo(px - RW, topY)
      c.closePath()
      c.fill()
      c.restore()
      // 展台
      const kp = m.k(0.1, 0.5, E.out3)
      c.save()
      c.globalAlpha *= kp
      c.fillStyle = lin(c, px - RW, 0, px + RW, 0, ['#1F2430', '#3A4150', '#1F2430'])
      c.fillRect(px - RW, topY, RW * 2, S * 0.28)
      c.beginPath()
      c.ellipse(px, topY + S * 0.28, RW, RH, 0, 0, Math.PI)
      c.fill()
      c.fillStyle = lin(c, px - RW, 0, px + RW, 0, ['#2A303C', '#4B5363', '#2A303C'])
      c.beginPath()
      c.ellipse(px, topY, RW, RH, 0, 0, Math.PI * 2)
      c.fill()
      c.strokeStyle = rgba(acc, 0.8)
      c.lineWidth = Math.max(1.5, u * 0.3)
      c.beginPath()
      c.ellipse(px, topY, RW * 0.92, RH * 0.85, 0, 0, Math.PI * 2)
      c.stroke()
      c.restore()
      const ki = m.k(0.3, 0.7, E.outBack)
      if (ki > 0) {
        const bob = Math.sin(t * 1.8) * u * 0.8
        const iy = cy - S * 0.55 - (1 - ki) * u * 8 + bob
        c.save()
        c.globalAlpha *= clamp(ki * 2)
        shadowRR(c, px - S / 2, iy, S, S, S * 0.12, '#FFFFFF', u * 3, u * 1.5)
        photo(c, m.s('img'), px - S / 2 + u * 0.5, iy + u * 0.5, S - u, S - u, S * 0.11, 190)
        c.restore()
        c.fillStyle = `rgba(0,0,0,${0.3 - bob / (u * 8) * 0.1})`
        c.beginPath()
        c.ellipse(px, topY, S * 0.38, RH * 0.4, 0, 0, Math.PI * 2)
        c.fill()
      }
      // 右侧文案
      const tx = m.P ? z.cx - z.W * 0.42 : px + RW + u * 4
      let ty = m.P ? topY + S * 0.28 + RH + u * 5 : cy - S * 0.7
      const k1 = m.k(0.8, 0.5, E.out3)
      if (k1 <= 0) return
      const ns = u * (m.P ? 3.8 : 3.8)
      text(c, m.s('text'), tx, ty, { size: ns, weight: 900, fam: 'sans', color: '#FFFFFF', align: 'left', a: k1, shadow: HALO, blur: u, maxW: m.P ? z.W * 0.84 : z.R - tx })
      ty += ns * 1.5
      const k2 = m.k(1.0, 0.5, E.outBack)
      if (k2 > 0 && m.s('price')) {
        const ps = u * (m.P ? 4.6 : 4.6)
        const pw = measure(c, m.s('price'), { size: ps, weight: 900, fam: 'num' }) + ps * 0.9
        c.save()
        c.translate(tx, ty + ps * 0.6)
        c.scale(k2, k2)
        fillRR(c, 0, -ps * 0.62, pw, ps * 1.24, ps * 0.2, acc)
        text(c, m.s('price'), pw / 2, ps * 0.04, { size: ps, weight: 900, fam: 'num', color: onColor(acc) })
        if (m.s('old')) {
          const ow = text(c, m.s('old'), pw + u * 1.4, ps * 0.1, { size: ps * 0.5, weight: 600, fam: 'num', color: 'rgba(255,255,255,0.7)', align: 'left', shadow: HALO, blur: u })
          c.fillStyle = 'rgba(255,255,255,0.8)'
          c.fillRect(pw + u * 1.2, ps * 0.08, ow + u * 0.4, Math.max(1.5, u * 0.18))
        }
        c.restore()
        ty += ps * 1.9
      }
      const pts = m
        .s('pts')
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 4)
      pts.forEach((p, i) => {
        const k = m.k(1.25 + i * 0.15, 0.4, E.out3)
        if (k <= 0) return
        const fs = u * (m.P ? 2.6 : 2.5)
        const yy = ty + i * fs * 1.8
        c.save()
        c.globalAlpha *= k
        c.translate((1 - k) * u * 3, 0)
        dot(c, tx + fs * 0.6, yy, fs * 0.6, rgba(acc, 0.2))
        icon(c, 'check', tx + fs * 0.6, yy, fs * 0.8, acc, { lw: 2.6 })
        text(c, p, tx + fs * 1.7, yy, { size: fs, weight: 700, fam: 'sans', color: '#FFFFFF', align: 'left', shadow: HALO, blur: u })
        c.restore()
      })
    }
  }),
  motion({
    id: 'pic-carousel',
    name: '3D 轮播图',
    cat: 'pic',
    sec: 7,
    build: 1.2,
    note: '三张图做成转盘式轮播：当前这张在正中最大最亮，左右两张缩小、变暗、斜着露出半张，每隔一会儿整组平滑地转到下一张；下方的说明文字跟着当前图切换，最下面一排圆点指示当前是第几张。多图展示、作品集、菜单 / 套餐、「三选一」、旅行景点合集',
    params: [P.image('img1', '图 1'), P.image('img2', '图 2'), P.image('img3', '图 3'), P.text('caps', '说明（| 分隔）', '清晨的码头|午后的老街|傍晚的海'), P.num('hold', '每张停留', 1.8, 0.8, 5, 0.1, '秒'), PY(0.45), P.accent('#FFFFFF')],
    draw(m) {
      const { c, T } = m
      const acc = m.col('accent', '#FFFFFF')
      const u = U(m)
      const z = zone(m)
      const cy = Y(m, 0.45)
      const k0 = m.k(0, 0.5, E.out3)
      if (k0 <= 0) return
      const imgs = [m.s('img1'), m.s('img2'), m.s('img3')]
      const caps = m.s('caps').split('|').map((s) => s.trim())
      const n = 3
      const hold = clamp(m.n('hold', 1.8), 0.4, 10)
      const per = hold + 0.6
      const el = Math.max(0, T - 0.8)
      const idx = Math.floor(el / per)
      const fr = clamp((el - idx * per - hold) / 0.6)
      const pos = idx + E.io3(fr)
      const W = m.P ? z.W * 0.66 : Math.min(z.W * 0.42, m.h * 0.56 * 1.3)
      const H = m.P ? W * 1.3 : W / 1.3
      const sp = m.P ? z.W * 0.42 : W * 0.78
      const items = imgs.map((img, i) => {
        let rel = (((i - pos) % n) + n) % n
        if (rel > n / 2) rel -= n
        return { img, i, rel }
      })
      items.sort((a, b) => Math.abs(b.rel) - Math.abs(a.rel))
      for (const it of items) {
        const ar = Math.abs(it.rel)
        if (ar > 1.4) continue
        const sc = lerp(1, 0.74, clamp(ar))
        c.save()
        c.globalAlpha *= k0
        c.translate(z.cx + it.rel * sp * k0, cy)
        c.transform(1, Math.sign(it.rel) * -0.06 * clamp(ar), 0, 1, 0, 0)
        c.scale(sc, sc)
        shadowRR(c, -W / 2, -H / 2, W, H, u * 1.4, '#000000', u * 3, u)
        photo(c, it.img, -W / 2, -H / 2, W, H, u * 1.4, 200 + it.i * 70)
        if (ar > 0.02) fillRR(c, -W / 2, -H / 2, W, H, u * 1.4, `rgba(0,0,0,${0.5 * clamp(ar)})`)
        else strokeRR(c, -W / 2, -H / 2, W, H, u * 1.4, rgba(acc, 0.9), Math.max(2, u * 0.3))
        c.restore()
      }
      const cur = ((Math.round(pos) % n) + n) % n
      const cap = caps[cur] ?? ''
      const ka = 1 - Math.sin(fr * Math.PI)
      if (cap) text(c, cap, z.cx, cy + H / 2 + u * 4, { size: u * (m.P ? 3.2 : 3), weight: 900, fam: 'sans', color: '#FFFFFF', a: k0 * ka, shadow: HALO, blur: u * 1.2, maxW: z.W })
      for (let i = 0; i < n; i++) {
        const on = i === cur
        fillRR(c, z.cx + (i - 1) * u * 3 - (on ? u * 1.4 : u * 0.5), cy + H / 2 + u * 8, on ? u * 2.8 : u, u, u * 0.5, on ? acc : 'rgba(255,255,255,0.45)')
      }
    }
  }),
  motion({
    id: 'pic-timeline',
    name: '照片时间线',
    cat: 'pic',
    sec: 6.5,
    build: 2.6,
    note: '一根细线从左往右画出来（竖屏从上往下），途经三个节点依次亮起：每个节点弹出一张带白边的小照片（上下交替排开）、一个强调色年份和一行说明。成长记录、品牌 / 公司历程、恋爱纪念、「这些年」、变化对比',
    params: [P.image('img1', '照片 1'), P.image('img2', '照片 2'), P.image('img3', '照片 3'), P.text('years', '年份（| 分隔）', '2019|2022|2026'), P.text('caps', '说明（| 分隔）', '第一次登台|开了工作室|一起走过七年'), PY(0.48), P.accent('#FBBF24')],
    draw(m) {
      const { c } = m
      const acc = m.col('accent', '#FBBF24')
      const u = U(m)
      const z = zone(m)
      const cy = Y(m, 0.48)
      const imgs = [m.s('img1'), m.s('img2'), m.s('img3')]
      const years = m.s('years').split('|').map((s) => s.trim())
      const caps = m.s('caps').split('|').map((s) => s.trim())
      const kl = m.k(0, 1.8, E.io2)
      if (kl <= 0) return
      const V = m.P
      const L0 = V ? m.h * 0.2 : z.L + u * 2
      const L1 = V ? m.h * 0.82 : z.R - u * 2
      const ax = V ? z.L + z.W * 0.16 : 0
      c.save()
      c.shadowColor = HALO
      c.shadowBlur = u
      c.fillStyle = 'rgba(255,255,255,0.85)'
      if (V) c.fillRect(ax - u * 0.15, L0, u * 0.3, (L1 - L0) * kl)
      else c.fillRect(L0, cy - u * 0.15, (L1 - L0) * kl, u * 0.3)
      c.restore()
      const PS = V ? Math.min(z.W * 0.36, (L1 - L0) / 3.6) : Math.min((L1 - L0) / 3.9, m.h * 0.26)
      for (let i = 0; i < 3; i++) {
        const f = (i + 0.5) / 3
        const at = lerp(L0, L1, f)
        const k = m.k(f * 1.8 - 0.1, 0.5, E.outBack)
        if (k <= 0) continue
        const nx = V ? ax : at
        const ny = V ? at : cy
        dot(c, nx, ny, u * 1.3 * k, acc)
        dot(c, nx, ny, u * 0.55 * k, '#FFFFFF')
        const side = V ? 1 : i % 2 ? 1 : -1
        const b = PS * 0.05
        const pw = PS
        const ph = PS * 0.8
        const px = V ? nx + u * 4 : nx - pw / 2
        const py = V ? ny - ph / 2 : side < 0 ? ny - u * 3 - ph : ny + u * 3
        c.save()
        c.translate(px + pw / 2, py + ph / 2)
        c.rotate((i - 1) * 0.03)
        c.scale(k, k)
        shadowRR(c, -pw / 2, -ph / 2, pw, ph, u * 0.4, '#FAFAF7', u * 2, u * 0.6)
        photo(c, imgs[i], -pw / 2 + b, -ph / 2 + b, pw - b * 2, ph - b * 2, u * 0.25, 30 + i * 90)
        c.restore()
        const kt = m.k(f * 1.8 + 0.15, 0.4, E.out3)
        if (kt <= 0) continue
        const ys = u * (V ? 3.2 : 2.8)
        if (V) {
          const tx = px + pw + u * 2.4
          text(c, years[i] ?? '', tx, ny - ys * 0.4, { size: ys, weight: 900, fam: 'num', color: acc, align: 'left', a: kt, shadow: HALO, blur: u })
          text(c, caps[i] ?? '', tx, ny + ys * 0.75, { size: u * 2.3, weight: 700, fam: 'sans', color: '#FFFFFF', align: 'left', a: kt, shadow: HALO, blur: u, maxW: z.R - tx })
        } else {
          const ty = side < 0 ? ny + u * 4 : ny - u * 4 - ys * 1.5
          text(c, years[i] ?? '', nx, ty + ys * 0.5, { size: ys, weight: 900, fam: 'num', color: acc, a: kt, shadow: HALO, blur: u })
          text(c, caps[i] ?? '', nx, ty + ys * 1.55, { size: u * 2.2, weight: 700, fam: 'sans', color: '#FFFFFF', a: kt, shadow: HALO, blur: u, maxW: PS * 1.2 })
        }
      }
    }
  }),
  motion({
    id: 'pic-pip',
    name: '画中画小窗',
    cat: 'pic',
    sec: 6,
    build: 1.0,
    note: '角落里滑出一个圆角画中画小窗（可选四个角），描一圈强调色细边和柔光，里面是图片 / 截图并有轻微推镜；左上角一枚「原视频」/「LIVE」小标签带闪烁红点，小窗下方挂一枚说明胶囊。引用原视频、对照素材、反应视频、教程里的参考图、「大家看右下角」',
    params: [
      P.image('img', '小窗图片'),
      P.text('tag', '角标', '原视频'),
      P.text('text', '说明', '@某某 的原视频'),
      P.pick('corner', '位置', 'br', [
        ['br', '右下'],
        ['bl', '左下'],
        ['tr', '右上'],
        ['tl', '左上']
      ]),
      P.num('size', '小窗大小', 100, 50, 160, 5, '%'),
      P.accent('#38BDF8')
    ],
    draw(m) {
      const { c, t } = m
      const acc = m.col('accent', '#38BDF8')
      const u = U(m)
      const z = zone(m)
      const k0 = m.k(0, 0.55, E.out4)
      if (k0 <= 0) return
      const W = m.w * (m.P ? 0.46 : 0.3) * clamp(m.n('size', 100) / 100, 0.3, 2)
      const H = W * (m.P ? 1.25 : 0.5625)
      const cn = m.s('corner', 'br')
      const right = cn === 'br' || cn === 'tr'
      const bottom = cn === 'br' || cn === 'bl'
      const capH = u * 4
      const x0 = right ? z.R - W : z.L
      const y0 = bottom ? m.h * (m.P ? 0.66 : 0.9) - H - capH : m.h * (m.P ? 0.14 : 0.08)
      const off = (1 - k0) * (W + z.L + u * 4) * (right ? 1 : -1)
      const r = u * 1.4
      c.save()
      c.translate(off, 0)
      c.save()
      c.shadowColor = rgba(acc, 0.6)
      c.shadowBlur = u * 2.4
      fillRR(c, x0, y0, W, H, r, '#000000')
      c.restore()
      kenburns(c, m.s('img'), x0, y0, W, H, r, 1.1, Math.sin(t * 0.3) * 0.5, 0, 220)
      strokeRR(c, x0, y0, W, H, r, acc, Math.max(2, u * 0.3))
      const tag = m.s('tag')
      if (tag) {
        const fs = u * 1.8
        const tw = measure(c, tag, { size: fs, weight: 800, fam: 'sans' }) + fs * 2.4
        fillRR(c, x0 + u, y0 + u, tw, fs * 1.9, fs * 0.95, 'rgba(0,0,0,0.6)')
        dot(c, x0 + u + fs * 0.85, y0 + u + fs * 0.95, fs * 0.3, Math.sin(t * 6) > 0 ? '#FF3B30' : 'rgba(255,59,48,0.35)')
        text(c, tag, x0 + u + fs * 1.5, y0 + u + fs * 1, { size: fs, weight: 800, fam: 'sans', color: '#FFFFFF', align: 'left' })
      }
      const kc = m.k(0.45, 0.4, E.out3)
      if (kc > 0 && m.s('text')) {
        const fs = u * 2.1
        c.save()
        c.globalAlpha *= kc
        pill(c, m.s('text'), right ? x0 + W : x0, y0 + H + capH * 0.6, { size: fs, bg: 'rgba(14,16,22,0.82)', color: '#FFFFFF', weight: 700, align: right ? 'right' : 'left', h: fs * 2, padX: fs * 0.9 })
        c.restore()
      }
      c.restore()
    }
  }),
  motion({
    id: 'pic-hex',
    name: '蜂窝拼图',
    cat: 'pic',
    sec: 5.5,
    build: 1.8,
    note: '三张图裁成六边形，像蜂巢一样错落拼在一起，一格接一格旋转着弹出来，每格一圈强调色描边；旁边还有一个空心六边形慢慢转动做点缀，另一侧滑入标题和小字。科技 / 团队 / 产品矩阵、三大亮点、品牌合集、「我们的三个方向」',
    params: [P.image('img1', '图 1'), P.image('img2', '图 2'), P.image('img3', '图 3'), P.text('text', '标题', '三条产品线\n一个目标'), P.text('sub', '小字', 'HARDWARE · SOFTWARE · SERVICE'), PY(0.47), P.accent('#A3E635')],
    draw(m) {
      const { c, t } = m
      const acc = m.col('accent', '#A3E635')
      const u = U(m)
      const z = zone(m)
      const cy = Y(m, 0.47)
      const R = Math.min(m.h * (m.P ? 0.12 : 0.17), z.W * (m.P ? 0.22 : 0.13))
      const g = 1.1
      const hx = m.P ? z.cx : z.cx - z.W * 0.18
      const hy = m.P ? cy - R * 0.9 : cy
      const pos: Array<[number, number]> = [
        [hx - (Math.sqrt(3) / 2) * R * g, hy - 0.75 * R * g],
        [hx + (Math.sqrt(3) / 2) * R * g, hy - 0.75 * R * g],
        [hx, hy + 0.75 * R * g]
      ]
      const imgs = [m.s('img1'), m.s('img2'), m.s('img3')]
      const kd = m.k(0.6, 0.6, E.out3)
      if (kd > 0) {
        c.save()
        c.translate(hx + Math.sqrt(3) * R * g, hy + 0.75 * R * g)
        c.rotate(t * 0.4)
        c.strokeStyle = rgba(acc, 0.7 * kd)
        c.lineWidth = Math.max(1.5, u * 0.25)
        ngon(c, 0, 0, R * 0.55, 6)
        c.stroke()
        c.restore()
      }
      pos.forEach(([x, y], i) => {
        const dt = m.T - (0.1 + i * 0.18)
        if (dt <= 0) return
        const sp = spring(dt, 13, 0.4)
        c.save()
        c.translate(x, y)
        c.rotate((1 - clamp(sp)) * 0.8)
        c.scale(sp, sp)
        c.save()
        c.shadowColor = 'rgba(0,0,0,0.45)'
        c.shadowBlur = u * 2
        ngon(c, 0, 0, R, 6)
        c.fillStyle = '#000000'
        c.fill()
        c.restore()
        c.save()
        ngon(c, 0, 0, R, 6)
        c.clip()
        photo(c, imgs[i], -R, -R, R * 2, R * 2, 0, 90 + i * 60)
        c.restore()
        c.strokeStyle = acc
        c.lineWidth = Math.max(2, u * 0.35)
        ngon(c, 0, 0, R, 6)
        c.stroke()
        c.restore()
      })
      const kt = m.k(0.7, 0.5, E.out3)
      if (kt <= 0) return
      const lines = m.s('text').split('\n').slice(0, 3)
      const ts = u * (m.P ? 4 : 3.8)
      const tx = m.P ? z.cx : hx + Math.sqrt(3) * R * g + R * 0.9
      const ty = m.P ? hy + 0.75 * R * g + R + u * 4 : cy - (lines.length * ts * 1.2) / 2 + ts * 0.3
      const al = m.P ? 'center' : 'left'
      lines.forEach((l, i) => text(c, l, tx + (1 - kt) * u * 3, ty + i * ts * 1.2, { size: ts, weight: 900, fam: 'sans', color: '#FFFFFF', align: al, a: kt, shadow: HALO, blur: u * 1.2, maxW: m.P ? z.W : z.R - tx }))
      if (m.s('sub')) text(c, m.s('sub'), tx, ty + lines.length * ts * 1.2 + u * 0.8, { size: u * 1.9, weight: 700, fam: 'sans', color: acc, align: al, a: kt, ls: u * 0.2, shadow: HALO, blur: u, maxW: m.P ? z.W : z.R - tx })
    }
  })
  // B-NEXT
]

const PIC_C: MotionAssetDef[] = [
  motion({
    id: 'pic-polaroid',
    name: '拍立得显影',
    cat: 'pic',
    sec: 6,
    build: 2.4,
    note: '一张拍立得从上方旋转着落下、轻轻弹一下停稳，照片区先是一片灰褐色，像真的相纸一样慢慢「显影」出画面（从暗到亮、从偏黄到正常），下方白边上手写体的日期和一句话逐字写出来，最后一枚胶带斜贴在顶边。回忆、旅行日记、vlog 开场、「那天」、纪念日',
    params: [P.image('img', '照片'), P.text('text', '手写字', '那天的风很温柔'), P.text('date', '日期', '2026.09.18'), PY(0.47), P.accent('#F6D365')],
    draw(m) {
      const { c, T } = m
      const acc = m.col('accent', '#F6D365')
      const u = U(m)
      const z = zone(m)
      const cy = Y(m, 0.47)
      const dt = T - 0.05
      if (dt <= 0) return
      const sp = spring(dt, 9, 0.45)
      const W = Math.min(z.W * (m.P ? 0.74 : 0.34), m.h * (m.P ? 0.42 : 0.62))
      const b = W * 0.06
      const ph = W - b * 2
      const H = b + ph + W * 0.28
      const yy = lerp(-m.h * 0.6, 0, clamp(sp, 0, 1.2))
      c.save()
      c.translate(z.cx, cy + yy)
      c.rotate(-0.05 + (1 - clamp(sp)) * 0.5)
      c.scale(lerp(1.06, 1, clamp(sp)), lerp(1.06, 1, clamp(sp)))
      shadowRR(c, -W / 2, -H / 2, W, H, u * 0.4, lin(c, 0, -H / 2, 0, H / 2, ['#FFFFFF', '#F3F1EA']), u * 3.2, u * 1.4)
      const px = -W / 2 + b
      const py = -H / 2 + b
      // 显影：底片色 → 正常
      const kd = m.k(0.7, 2.2, E.io2)
      photo(c, m.s('img'), px, py, ph, ph, 0, 30)
      if (kd < 1) {
        c.fillStyle = `rgba(58,48,38,${0.94 * (1 - kd)})`
        c.fillRect(px, py, ph, ph)
        c.save()
        c.globalCompositeOperation = 'lighter'
        c.fillStyle = `rgba(120,90,30,${0.22 * Math.sin(kd * Math.PI)})`
        c.fillRect(px, py, ph, ph)
        c.restore()
      }
      // 相纸边缘的内阴影
      c.strokeStyle = 'rgba(0,0,0,0.12)'
      c.lineWidth = Math.max(1, u * 0.15)
      c.strokeRect(px, py, ph, ph)
      const capY = py + ph + (H / 2 - (py + ph)) / 2
      const kw = m.k(1.6, 1.4, E.lin)
      if (kw > 0) {
        const s = m.s('text')
        const fs = Math.min(W * 0.085, u * 3.2)
        text(c, typed(s, kw), -W / 2 + b * 1.4, capY - fs * 0.45, { size: fs, weight: 400, fam: 'hand', color: '#2B2B33', align: 'left', maxW: W - b * 2.8 })
        if (m.s('date')) text(c, m.s('date'), W / 2 - b * 1.4, capY + fs * 0.75, { size: fs * 0.62, weight: 400, fam: 'hand', color: '#8A8578', align: 'right', a: clamp(kw * 2) })
      }
      // 胶带
      const kt = m.k(2.4, 0.35, E.outBack)
      if (kt > 0) {
        c.save()
        c.translate(0, -H / 2)
        c.rotate(0.06)
        c.scale(kt, kt)
        c.fillStyle = rgba(acc, 0.72)
        const tw = W * 0.34
        const th = W * 0.085
        c.beginPath()
        c.moveTo(-tw / 2, -th / 2)
        for (let i = 0; i <= 6; i++) c.lineTo(-tw / 2 + (tw * i) / 6, -th / 2 + (i % 2 ? th * 0.08 : 0))
        for (let i = 6; i >= 0; i--) c.lineTo(-tw / 2 + (tw * i) / 6, th / 2 - (i % 2 ? th * 0.08 : 0))
        c.closePath()
        c.fill()
        c.fillStyle = 'rgba(255,255,255,0.22)'
        c.fillRect(-tw / 2, -th / 2, tw, th * 0.3)
        c.restore()
      }
      c.restore()
    }
  }),
  motion({
    id: 'pic-filmstrip',
    name: '胶片条滚动',
    cat: 'pic',
    sec: 7,
    build: 1.0,
    note: '一条带齿孔的黑色电影胶片横穿画面（竖屏改为纵向），四格画面跟着胶片匀速滚动；经过中间取景位时那一格变亮、放大一点并亮起强调色框，胶片边上印着细小的编号和 KODAK 风格字样，下方显示当前格的说明。作品合集、拍摄花絮、旅行串烧、「这一年」回顾',
    params: [P.image('img1', '图 1'), P.image('img2', '图 2'), P.image('img3', '图 3'), P.image('img4', '图 4'), P.text('caps', '说明（| 分隔）', '出发|路上|山顶|回家'), P.text('mark', '片边字样', 'CM 400 · FILM'), P.num('rate', '滚动速度', 1, 0.2, 3, 0.1), PY(0.46), P.accent('#FBBF24')],
    draw(m) {
      const { c, T } = m
      const acc = m.col('accent', '#FBBF24')
      const u = U(m)
      const z = zone(m)
      const cy = Y(m, 0.46)
      const k0 = m.k(0, 0.6, E.out3)
      if (k0 <= 0) return
      const V = m.P
      const imgs = [m.s('img1'), m.s('img2'), m.s('img3'), m.s('img4')]
      const caps = m.s('caps').split('|').map((s) => s.trim())
      // 胶片坐标系：沿长轴 a，横轴 b；竖屏旋转 90°
      const FH = V ? Math.min(m.w * 0.62, z.W * 0.8) : Math.min(m.h * 0.38, z.W * 0.3)
      const fw = FH * 0.74 * 1.32
      const gap = FH * 0.08
      const per = fw + gap
      const len = V ? m.h * 1.2 : m.w * 1.2
      const rate = clamp(m.n('rate', 1), 0.1, 5)
      const scroll = T * per * 0.32 * rate
      c.save()
      if (V) {
        c.translate(m.w / 2, cy)
        c.rotate(Math.PI / 2)
      } else c.translate(m.w / 2, cy)
      c.globalAlpha *= k0
      c.translate(0, (1 - k0) * FH * 0.4)
      // 片基
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.5)'
      c.shadowBlur = u * 3
      c.fillStyle = '#121214'
      c.fillRect(-len / 2, -FH / 2, len, FH)
      c.restore()
      // 齿孔
      const hp = FH * 0.075
      const hs = hp * 1.7
      const off = scroll % hs
      c.fillStyle = 'rgba(235,230,220,0.85)'
      for (let x = -len / 2 - hs + off; x < len / 2; x += hs) {
        fillRR(c, x, -FH / 2 + hp * 0.45, hp, hp * 0.8, hp * 0.18, 'rgba(235,230,220,0.85)')
        fillRR(c, x, FH / 2 - hp * 1.25, hp, hp * 0.8, hp * 0.18, 'rgba(235,230,220,0.85)')
      }
      const ih = FH * 0.7
      const n0 = Math.floor((-len / 2 - scroll) / per) - 1
      let best = { d: 1e9, i: 0 }
      for (let j = n0; j * per + scroll < len / 2 + per; j++) {
        const x = j * per + scroll
        const idx = ((j % 4) + 4) % 4
        const d = Math.abs(x + fw / 2)
        const near = clamp(1 - d / (per * 0.6))
        if (d < best.d) best = { d, i: idx }
        const sc = 1 + near * 0.06
        c.save()
        c.translate(x + fw / 2, 0)
        c.scale(sc, sc)
        if (V) {
          c.rotate(-Math.PI / 2)
          photo(c, imgs[idx], -ih / 2, -fw / 2, ih, fw, u * 0.3, 40 + idx * 70)
          if (near < 1) fillRR(c, -ih / 2, -fw / 2, ih, fw, u * 0.3, `rgba(0,0,0,${0.5 * (1 - near)})`)
          if (near > 0.05) strokeRR(c, -ih / 2, -fw / 2, ih, fw, u * 0.3, rgba(acc, near), Math.max(2, u * 0.35))
        } else {
          photo(c, imgs[idx], -fw / 2, -ih / 2, fw, ih, u * 0.3, 40 + idx * 70)
          if (near < 1) fillRR(c, -fw / 2, -ih / 2, fw, ih, u * 0.3, `rgba(0,0,0,${0.5 * (1 - near)})`)
          if (near > 0.05) strokeRR(c, -fw / 2, -ih / 2, fw, ih, u * 0.3, rgba(acc, near), Math.max(2, u * 0.35))
        }
        c.restore()
        // 片边编号
        text(c, `${((j % 24) + 24) % 24 + 1}A`, x + fw * 0.15, -FH / 2 + hp * 0.9 + hp * 0.9, { size: hp * 0.7, weight: 700, fam: 'mono', color: 'rgba(251,191,36,0.75)', align: 'left' })
        if (idx === 0 && m.s('mark')) text(c, m.s('mark'), x + fw * 0.95, FH / 2 - hp * 1.8, { size: hp * 0.7, weight: 700, fam: 'mono', color: 'rgba(251,191,36,0.75)', align: 'right' })
      }
      c.restore()
      const cap = caps[best.i] ?? ''
      if (cap) {
        const fs = u * (V ? 3.2 : 3)
        const capY = V ? m.h * 0.86 : cy + FH / 2 + u * 4.5
        pill(c, cap, z.cx, capY, { size: fs, bg: 'rgba(14,16,22,0.8)', color: '#FFFFFF', weight: 800, a: k0, h: fs * 1.9, padX: fs * 0.9 })
      }
    }
  }),
  motion({
    id: 'pic-magazine',
    name: '杂志封面',
    cat: 'pic',
    sec: 6.5,
    build: 2.2,
    note: '一张完整的时尚杂志封面：照片铺满卡面并缓慢推镜，顶部超大衬线刊名从下往上「升」出来，刊名下一行期号；左侧三条封面标题依次滑入（第一条强调色大字），右下角一枚圆形价格贴、左下角条形码。人物专访、个人品牌、年度人物、穿搭 / 美妆封面、「我上封面了」',
    params: [P.image('img', '封面照片'), P.text('text', '刊名', 'VOGUE'), P.text('issue', '期号', 'NO.09 · 2026 秋季刊'), P.text('lines', '封面标题（| 分隔）', '她把日子过成了诗|独家专访 · 十年之后|秋冬 30 套通勤穿搭'), P.text('badge', '圆贴', '¥30'), P.accent('#E11D48')],
    draw(m) {
      const { c, t } = m
      const acc = m.col('accent', '#E11D48')
      const u = U(m)
      const z = zone(m)
      const k0 = m.k(0, 0.6, E.out3)
      if (k0 <= 0) return
      const H = m.h * (m.P ? 0.66 : 0.84)
      const W = Math.min(H * 0.75, z.W * (m.P ? 0.88 : 0.5))
      const HH = W / 0.75
      const x0 = z.cx - W / 2
      const y0 = m.h * (m.P ? 0.42 : 0.5) - HH / 2
      c.save()
      c.globalAlpha *= k0
      c.translate(0, (1 - k0) * u * 4)
      shadowRR(c, x0, y0, W, HH, u * 0.4, '#000000', u * 4, u * 1.5)
      kenburns(c, m.s('img'), x0, y0, W, HH, u * 0.4, 1.14 - t * 0.008, 0, -0.2, 200)
      // 顶部压暗让刊名可读
      c.save()
      rr(c, x0, y0, W, HH, u * 0.4)
      c.clip()
      c.fillStyle = lin(c, 0, y0, 0, y0 + HH * 0.3, ['rgba(0,0,0,0.45)', 'rgba(0,0,0,0)'])
      c.fillRect(x0, y0, W, HH * 0.3)
      c.fillStyle = lin(c, 0, y0 + HH * 0.55, 0, y0 + HH, ['rgba(0,0,0,0)', 'rgba(0,0,0,0.55)'])
      c.fillRect(x0, y0 + HH * 0.55, W, HH * 0.45)
      // 刊名
      const km = m.k(0.3, 0.8, E.out4)
      const ms = Math.min(W * 0.24, (W * 0.86 * 100) / Math.max(1, measure(c, m.s('text'), { size: 100, weight: 900, fam: 'serif' })))
      if (km > 0) {
        c.save()
        c.beginPath()
        c.rect(x0, y0 + W * 0.02, W, ms * 1.05)
        c.clip()
        text(c, m.s('text'), z.cx, y0 + W * 0.04 + ms * 0.5 + (1 - km) * ms, { size: ms, weight: 900, fam: 'serif', color: '#FFFFFF', maxW: W * 0.92, ls: W * 0.006 })
        c.restore()
      }
      c.restore()
      const ki = m.k(0.8, 0.5, E.out3)
      const is = Math.max(u * 1.6, W * 0.036)
      if (ki > 0) text(c, m.s('issue'), z.cx, y0 + W * 0.04 + ms * 1.15, { size: is, weight: 700, fam: 'sans', color: '#FFFFFF', a: ki, ls: is * 0.2, shadow: HALO, blur: u })
      // 封面标题
      const lines = m.s('lines').split('|').map((s) => s.trim()).filter(Boolean).slice(0, 4)
      let ly = y0 + HH * 0.55
      lines.forEach((l, i) => {
        const k = m.k(1.0 + i * 0.22, 0.5, E.out3)
        const fs = i === 0 ? W * 0.078 : W * 0.05
        if (k > 0) {
          c.save()
          c.globalAlpha *= k
          c.translate((1 - k) * -u * 4, 0)
          if (i === 0) fillRR(c, x0 + W * 0.06, ly - fs * 0.95, W * 0.012, fs * 1.9, 0, acc)
          para(c, l, x0 + W * 0.09, ly - (i === 0 ? fs * 0.45 : 0), { size: fs, weight: 900, fam: i === 0 ? 'serif' : 'sans', maxW: i === 0 ? W * 0.84 : W * 0.6, lh: 1.15, lines: 2, color: i === 0 ? '#FFFFFF' : 'rgba(255,255,255,0.92)', align: 'left' })
          c.restore()
        }
        ly += fs * (i === 0 ? 2.6 : 1.9)
      })
      // 条码
      const kb = m.k(1.6, 0.4, E.out3)
      if (kb > 0) {
        const bw = W * 0.16
        const bh = W * 0.08
        const bx = x0 + W * 0.06
        const by = y0 + HH - bh - W * 0.05
        fillRR(c, bx - u * 0.4, by - u * 0.4, bw + u * 0.8, bh + u * 0.8, u * 0.2, rgba('#FFFFFF', kb))
        for (let i = 0; i < 28; i++) {
          const ww = (hash(i, 7) > 0.6 ? 2 : 1) * bw * 0.014
          c.fillStyle = `rgba(0,0,0,${kb})`
          c.fillRect(bx + (bw * i) / 28, by, ww, bh)
        }
      }
      // 圆贴
      const kc = m.k(1.9, 0.5, E.outBack)
      if (kc > 0 && m.s('badge')) {
        const R = W * 0.1
        c.save()
        c.translate(x0 + W - R * 1.4, y0 + HH - R * 1.5)
        c.rotate(-0.25 + Math.sin(t * 1.5) * 0.04)
        c.scale(kc, kc)
        c.fillStyle = acc
        star(c, 0, 0, R, R * 0.88, 16)
        c.fill()
        text(c, m.s('badge'), 0, R * 0.04, { size: R * 0.62, weight: 900, fam: 'num', color: onColor(acc), maxW: R * 1.5 })
        c.restore()
      }
      c.restore()
    }
  }),
  motion({
    id: 'pic-triptych',
    name: '三联竖条',
    cat: 'pic',
    sec: 6,
    build: 1.6,
    note: '画面中间切成三条竖长图，像百叶门一样错位滑进来（中间那条从下往上、两边从上往下），停稳后三条一起缓慢视差推镜；每条底部有一块渐变遮罩，上面写编号和一个关键词，最后一根强调色细线从左到右把三条连起来。三个要点、三种风格对比、三站行程、三位嘉宾、「春 / 夏 / 秋」',
    params: [P.image('img1', '图 1'), P.image('img2', '图 2'), P.image('img3', '图 3'), P.text('caps', '关键词（| 分隔）', '晨光|热浪|晚风'), P.text('subs', '小字（| 分隔）', '06:12|13:40|19:05'), PY(0.48), P.accent('#F97316')],
    draw(m) {
      const { c, t } = m
      const acc = m.col('accent', '#F97316')
      const u = U(m)
      const z = zone(m)
      const cy = Y(m, 0.48)
      const imgs = [m.s('img1'), m.s('img2'), m.s('img3')]
      const caps = m.s('caps').split('|').map((s) => s.trim())
      const subs = m.s('subs').split('|').map((s) => s.trim())
      const TW = z.W * (m.P ? 0.96 : 0.66)
      const g = u * 1.2
      const sw = (TW - g * 2) / 3
      const sh = Math.min(m.h * (m.P ? 0.5 : 0.7), sw * (m.P ? 2.6 : 2.1))
      const x0 = z.cx - TW / 2
      const y0 = cy - sh / 2
      for (let i = 0; i < 3; i++) {
        const k = m.k(0.05 + i * 0.16, 0.8, E.out4)
        if (k <= 0) continue
        const dir = i === 1 ? 1 : -1
        const x = x0 + i * (sw + g)
        c.save()
        c.beginPath()
        c.rect(x - u, y0 - u * 4, sw + u * 2, sh + u * 8)
        c.clip()
        c.translate(0, dir * (1 - k) * sh * 1.05)
        shadowRR(c, x, y0, sw, sh, u * 0.8, '#000000', u * 2, u)
        kenburns(c, imgs[i], x, y0, sw, sh, u * 0.8, 1.2, Math.sin(t * 0.25 + i) * 0.7, 0, 60 + i * 80)
        c.save()
        rr(c, x, y0, sw, sh, u * 0.8)
        c.clip()
        c.fillStyle = lin(c, 0, y0 + sh * 0.55, 0, y0 + sh, ['rgba(0,0,0,0)', 'rgba(0,0,0,0.75)'])
        c.fillRect(x, y0 + sh * 0.55, sw, sh * 0.45)
        c.restore()
        c.restore()
        const kt = m.k(0.7 + i * 0.16, 0.5, E.out3)
        if (kt > 0) {
          const fs = Math.min(sw * 0.2, u * (m.P ? 3.4 : 3.6))
          text(c, `0${i + 1}`, x + sw * 0.1, y0 + sh - fs * 2.7, { size: fs * 0.55, weight: 800, fam: 'num', color: acc, align: 'left', a: kt })
          text(c, caps[i] ?? '', x + sw * 0.1, y0 + sh - fs * 1.65 + (1 - kt) * u * 2, { size: fs, weight: 900, fam: 'sans', color: '#FFFFFF', align: 'left', a: kt, maxW: sw * 0.84, shadow: HALO, blur: u })
          if (subs[i]) text(c, subs[i], x + sw * 0.1, y0 + sh - fs * 0.65, { size: fs * 0.48, weight: 700, fam: 'num', color: 'rgba(255,255,255,0.78)', align: 'left', a: kt, ls: u * 0.15 })
        }
      }
      const kl = m.k(1.4, 0.8, E.io2)
      if (kl > 0) {
        const ly = y0 + sh + u * 3
        fillRR(c, x0, ly, TW * kl, Math.max(2, u * 0.35), u * 0.2, acc)
        for (let i = 0; i < 3; i++) {
          const cx = x0 + i * (sw + g) + sw / 2
          if ((cx - x0) / TW <= kl) dot(c, cx, ly + u * 0.17, u * 0.8, acc)
        }
      }
    }
  }),
  motion({
    id: 'pic-loupe',
    name: '放大镜细节',
    cat: 'pic',
    sec: 6.5,
    build: 1.6,
    note: '一张图卡上出现一枚圆形放大镜，沿着一条平滑路线在图上游走，最后停在你指定的位置；镜片里是 2.4 倍放大的局部画面，带玻璃高光和金属镜框，镜柄斜向右下；停稳后旁边弹出一枚引线标签说明「看这里」。看细节、产品做工、找不同、证据 / 截图放大、教程里的重点区域',
    params: [P.image('img', '图片'), P.text('text', '标签', '注意这里的走线'), P.num('fx', '停留点 横向', 0.66, 0, 1, 0.01), P.num('fy', '停留点 纵向', 0.42, 0, 1, 0.01), P.num('zoom', '放大倍数', 2.4, 1.5, 4, 0.1, '×'), PY(0.48), P.accent('#FACC15')],
    draw(m) {
      const { c } = m
      const acc = m.col('accent', '#FACC15')
      const u = U(m)
      const z = zone(m)
      const cy = Y(m, 0.48)
      const k0 = m.k(0, 0.5, E.out3)
      if (k0 <= 0) return
      const W = m.P ? z.W * 0.92 : Math.min(z.W * 0.6, m.h * 0.66 * 1.5)
      const H = m.P ? W * 1.15 : W / 1.5
      const x0 = z.cx - W / 2
      const y0 = cy - H / 2
      const tone = 210
      const path = m.s('img')
      c.save()
      c.globalAlpha *= k0
      c.translate(0, (1 - k0) * u * 3)
      shadowRR(c, x0, y0, W, H, u * 1.2, '#000000', u * 3, u)
      photo(c, path, x0, y0, W, H, u * 1.2, tone)
      c.restore()
      // 游走路线：从左下绕到停留点
      const fx = clamp(m.n('fx', 0.66))
      const fy = clamp(m.n('fy', 0.42))
      const km = m.k(0.4, 1.6, E.io3)
      if (km <= 0) return
      const p0 = [0.22, 0.72]
      const p1 = [0.4, 0.2]
      const p2 = [fx, fy]
      const q = km
      const ux = (1 - q) * (1 - q) * p0[0] + 2 * (1 - q) * q * p1[0] + q * q * p2[0]
      const uy = (1 - q) * (1 - q) * p0[1] + 2 * (1 - q) * q * p1[1] + q * q * p2[1]
      const lx = x0 + W * ux
      const ly = y0 + H * uy
      const R = Math.min(W, H) * 0.2 * clamp(m.k(0.4, 0.4, E.outBack), 0, 1.2)
      const Z = clamp(m.n('zoom', 2.4), 1.2, 6)
      // 镜柄
      c.save()
      c.translate(lx, ly)
      c.rotate(Math.PI / 4)
      fillRR(c, R * 0.98, -R * 0.13, R * 0.95, R * 0.26, R * 0.13, lin(c, 0, -R * 0.13, 0, R * 0.13, ['#3B3F48', '#15171C', '#3B3F48']))
      c.restore()
      // 镜片里的放大画面
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.5)'
      c.shadowBlur = u * 2.4
      dot(c, lx, ly, R + u * 0.6, '#1A1C22')
      c.restore()
      c.save()
      c.beginPath()
      c.arc(lx, ly, R, 0, Math.PI * 2)
      c.clip()
      photo(c, path, lx - (lx - x0) * Z, ly - (ly - y0) * Z, W * Z, H * Z, 0, tone)
      c.fillStyle = radial(c, lx, ly, R * 0.6, R, ['rgba(0,0,0,0)', 'rgba(0,0,0,0.28)'])
      c.fillRect(lx - R, ly - R, R * 2, R * 2)
      c.fillStyle = 'rgba(255,255,255,0.18)'
      c.beginPath()
      c.ellipse(lx - R * 0.32, ly - R * 0.42, R * 0.5, R * 0.22, -0.5, 0, Math.PI * 2)
      c.fill()
      c.restore()
      c.strokeStyle = lin(c, lx - R, ly - R, lx + R, ly + R, ['#E5E7EB', '#6B7280', '#F3F4F6'])
      c.lineWidth = Math.max(3, R * 0.1)
      c.beginPath()
      c.arc(lx, ly, R, 0, Math.PI * 2)
      c.stroke()
      // 标签
      const kl = m.k(2.0, 0.5, E.out3)
      if (kl > 0 && m.s('text')) {
        const fs = u * (m.P ? 2.5 : 2.6)
        const left = fx > 0.55
        const ex = lx + (left ? -1 : 1) * (R * 1.1 + u * 6)
        const ey = ly - R * 0.9
        c.save()
        c.globalAlpha *= kl
        c.strokeStyle = acc
        c.lineWidth = Math.max(2, u * 0.3)
        c.beginPath()
        c.moveTo(lx + (left ? -1 : 1) * R * 0.72, ly - R * 0.72)
        c.lineTo(lerp(lx + (left ? -1 : 1) * R * 0.72, ex, kl), lerp(ly - R * 0.72, ey, kl))
        c.stroke()
        pill(c, m.s('text'), ex, ey, { size: fs, bg: acc, color: onColor(acc), weight: 800, align: left ? 'right' : 'left', h: fs * 2, padX: fs * 0.8 })
        c.restore()
      }
    }
  }),
  motion({
    id: 'pic-quote',
    name: '金句压图',
    cat: 'pic',
    sec: 7,
    build: 2.4,
    note: '一张照片做底的金句卡：照片缓慢推镜、从下往上压一层深色渐变，左上角一枚超大的强调色引号先「砸」下来，金句以衬线字逐行浮现（重点词可用【】标强调色），最后一根细线和作者署名滑入。名人名言、书摘、电影台词、读书分享、片尾金句、朋友圈文案',
    params: [P.image('img', '背景照片'), P.text('text', '金句', '你要悄悄拔尖，然后【惊艳】所有人。'), P.text('by', '署名', '—— 摘自《人间值得》'), PY(0.48), P.accent('#F59E0B')],
    draw(m) {
      const { c, t } = m
      const acc = m.col('accent', '#F59E0B')
      const u = U(m)
      const z = zone(m)
      const cy = Y(m, 0.48)
      const k0 = m.k(0, 0.6, E.out3)
      if (k0 <= 0) return
      const W = m.P ? z.W * 0.92 : Math.min(z.W * 0.62, m.h * 0.7 * 1.5)
      const H = m.P ? W * 1.3 : W / 1.5
      const x0 = z.cx - W / 2
      const y0 = cy - H / 2
      c.save()
      c.globalAlpha *= k0
      c.translate(0, (1 - k0) * u * 3)
      shadowRR(c, x0, y0, W, H, u * 1.2, '#000000', u * 3.5, u * 1.2)
      kenburns(c, m.s('img'), x0, y0, W, H, u * 1.2, 1.12 + t * 0.006, -0.3, 0.2, 190)
      c.save()
      rr(c, x0, y0, W, H, u * 1.2)
      c.clip()
      c.fillStyle = lin(c, 0, y0, 0, y0 + H, ['rgba(8,10,14,0.25)', 'rgba(8,10,14,0.55)', 'rgba(8,10,14,0.88)'])
      c.fillRect(x0, y0, W, H)
      c.restore()
      c.restore()
      const pad = W * 0.09
      const kq = m.k(0.4, 0.5, E.outBack)
      const qs = W * (m.P ? 0.3 : 0.2)
      if (kq > 0) {
        c.save()
        c.translate(x0 + pad + qs * 0.25, y0 + pad + qs * 0.3)
        c.scale(lerp(2, 1, clamp(kq)), lerp(2, 1, clamp(kq)))
        text(c, '\u201C', 0, qs * 0.15, { size: qs, weight: 900, fam: 'serif', color: acc, a: clamp(kq), align: 'left' })
        c.restore()
      }
      // 金句：逐行浮现，【】内强调色
      const raw = m.s('text')
      const plain = raw.replace(/[【】]/g, '')
      const fs = Math.min(W * (m.P ? 0.085 : 0.06), u * (m.P ? 4.4 : 4.2))
      setFont(c, fs, 800, 'serif')
      const lines = wrap(c, plain, balanceW(c, plain, { size: fs, weight: 800, fam: 'serif', maxW: W - pad * 2 })).slice(0, 5)
      setFont(c, fs, 800, 'serif')
      // 强调区间（按纯文本下标）
      const hi: boolean[] = []
      let on = false
      for (const ch of Array.from(raw)) {
        if (ch === '【') on = true
        else if (ch === '】') on = false
        else hi.push(on)
      }
      const lh = fs * 1.45
      const by = y0 + H - pad - u * 4
      const top = by - lines.length * lh - u * 2
      let gi = 0
      lines.forEach((ln, i) => {
        const k = m.k(0.8 + i * 0.3, 0.6, E.out3)
        const arr = Array.from(ln)
        if (k <= 0) {
          gi += arr.length
          return
        }
        let x = x0 + pad
        const y = top + i * lh + (1 - k) * u * 2
        c.save()
        c.globalAlpha *= k
        c.shadowColor = HALO
        c.shadowBlur = u
        c.textBaseline = 'middle'
        c.textAlign = 'left'
        for (const ch of arr) {
          c.fillStyle = hi[gi] ? acc : '#FFFFFF'
          c.fillText(ch, x, y)
          x += c.measureText(ch).width
          gi++
        }
        c.restore()
      })
      const kb = m.k(0.9 + lines.length * 0.3, 0.5, E.out3)
      if (kb > 0) {
        fillRR(c, x0 + pad, by - u * 0.6, u * 5 * kb, Math.max(2, u * 0.3), 0, acc)
        if (m.s('by')) text(c, m.s('by'), x0 + pad + u * 6.5, by, { size: u * (m.P ? 2.2 : 2), weight: 600, fam: 'serif', color: 'rgba(255,255,255,0.85)', align: 'left', a: kb, maxW: W - pad * 2 - u * 6.5 })
      }
    }
  }),
  motion({
    id: 'pic-flip',
    name: '翻转卡 前后',
    cat: 'pic',
    sec: 6,
    build: 1.2,
    note: '一张图卡带透视感地绕竖轴翻过来：正面是「之前」，转到侧面时卡片变窄、边缘露出厚度、表面扫过一道反光，背面是「之后」；顶部的角标跟着从「BEFORE」换成「AFTER」并变成强调色，可设定翻转时刻和是否来回翻。改造前后、减脂 / 装修 / 修图对比、「三个月后」、反转剧情',
    params: [P.image('img1', '之前'), P.image('img2', '之后'), P.text('t1', '正面角标', 'BEFORE'), P.text('t2', '背面角标', 'AFTER'), P.text('text', '说明', '三个月，换了一个人'), P.num('at', '翻转时刻', 1.6, 0.4, 8, 0.1, '秒'), P.flag('loop', '来回翻', false), PY(0.47), P.accent('#34D399')],
    draw(m) {
      const { c, T } = m
      const acc = m.col('accent', '#34D399')
      const u = U(m)
      const z = zone(m)
      const cy = Y(m, 0.47)
      const k0 = m.k(0, 0.5, E.outBack)
      if (k0 <= 0) return
      const W = m.P ? z.W * 0.78 : Math.min(z.W * 0.34, m.h * 0.6 * 0.8)
      const H = W * 1.25
      const at = m.n('at', 1.6)
      let fp = clamp((T - at) / 0.9)
      if (m.b('loop')) {
        const cyc = Math.max(0, T - at) % 5
        fp = cyc < 2.5 ? clamp(cyc / 0.9) : 1 - clamp((cyc - 2.5) / 0.9)
      }
      const ang = E.io3(fp) * Math.PI
      const cs = Math.cos(ang)
      const back = cs < 0
      const sx = Math.max(0.02, Math.abs(cs))
      const th = u * 1.2 * Math.sin(ang)
      c.save()
      c.translate(z.cx, cy)
      c.scale(k0, k0)
      // 厚度边
      if (th > 0.5) fillRR(c, (back ? -1 : 1) * (W / 2) * sx - (back ? th : 0), -H / 2, th, H, u * 0.3, '#E5E7EB')
      c.save()
      c.scale(sx, 1)
      c.transform(1, (back ? 1 : -1) * Math.sin(ang) * 0.12, 0, 1, 0, 0)
      shadowRR(c, -W / 2, -H / 2, W, H, u * 1.2, '#FFFFFF', u * 3, u * 1.2)
      photo(c, back ? m.s('img2') : m.s('img1'), -W / 2 + u * 0.5, -H / 2 + u * 0.5, W - u, H - u, u * 1.1, back ? 150 : 230)
      // 翻转时的反光
      const gl = Math.sin(ang)
      if (gl > 0.02) {
        c.save()
        rr(c, -W / 2, -H / 2, W, H, u * 1.2)
        c.clip()
        c.fillStyle = `rgba(0,0,0,${0.35 * gl})`
        c.fillRect(-W / 2, -H / 2, W, H)
        c.restore()
        sheen(c, -W / 2, -H / 2, W, H, fp, u * 1.2, 'rgba(255,255,255,0.45)', 0.3)
      }
      // 角标
      const tag = back ? m.s('t2') : m.s('t1')
      if (tag) {
        const fs = u * (m.P ? 1.9 : 1.8)
        pill(c, tag, -W / 2 + u * 2, -H / 2 + u * 3, { size: fs, bg: back ? acc : 'rgba(14,16,22,0.78)', color: back ? onColor(acc) : '#FFFFFF', weight: 900, align: 'left', h: fs * 1.9, padX: fs * 0.8 })
      }
      c.restore()
      c.restore()
      const kc = m.k(at + 0.8, 0.5, E.out3)
      if (kc > 0 && m.s('text')) {
        text(c, m.s('text'), z.cx, cy + (H / 2) * k0 + u * 4.5, { size: u * (m.P ? 3.2 : 3), weight: 900, fam: 'sans', color: '#FFFFFF', a: kc, shadow: HALO, blur: u * 1.2, maxW: z.W })
      }
    }
  }),
  motion({
    id: 'pic-scrapbook',
    name: '手账拼贴',
    cat: 'pic',
    sec: 6.5,
    build: 2.2,
    note: '手账本风格的拼贴：米白纸卡上三张照片一张张斜着「拍」上去，每张边角各贴一条半透明和纸胶带（带撕边和条纹），旁边手写体标题逐字写出，再落下一枚贴纸星星和一个手绘箭头指向主图。旅行手账、周末日记、生活碎片、恋爱纪念、vlog 片头',
    params: [P.image('img1', '主图'), P.image('img2', '图 2'), P.image('img3', '图 3'), P.text('text', '手写标题', '周末去海边啦'), P.text('note', '小字', '天气晴 · 心情 100 分'), PY(0.48), P.accent('#F472B6')],
    draw(m) {
      const { c } = m
      const acc = m.col('accent', '#F472B6')
      const u = U(m)
      const z = zone(m)
      const cy = Y(m, 0.48)
      const k0 = m.k(0, 0.5, E.out3)
      if (k0 <= 0) return
      const CW = m.P ? z.W * 0.94 : Math.min(z.W * 0.66, m.h * 0.78 * 1.45)
      const CH = m.P ? CW * 1.3 : CW / 1.45
      const x0 = z.cx - CW / 2
      const y0 = cy - CH / 2
      c.save()
      c.globalAlpha *= k0
      c.translate(0, (1 - k0) * u * 3)
      shadowRR(c, x0, y0, CW, CH, u * 0.8, '#F7F2E8', u * 3, u)
      // 点阵纸
      c.fillStyle = 'rgba(120,100,80,0.18)'
      const gs = u * 2.4
      for (let gx = x0 + gs; gx < x0 + CW - gs * 0.5; gx += gs) for (let gy = y0 + gs; gy < y0 + CH - gs * 0.5; gy += gs) c.fillRect(gx, gy, Math.max(1, u * 0.18), Math.max(1, u * 0.18))
      c.restore()
      const tape = (x: number, y: number, w: number, r: number, col: string): void => {
        c.save()
        c.translate(x, y)
        c.rotate(r)
        const h = w * 0.3
        c.beginPath()
        c.moveTo(-w / 2, -h / 2)
        c.lineTo(w / 2, -h / 2)
        for (let i = 0; i <= 4; i++) c.lineTo(w / 2 + (i % 2 ? -h * 0.08 : 0), -h / 2 + (h * i) / 4)
        c.lineTo(-w / 2, h / 2)
        for (let i = 4; i >= 0; i--) c.lineTo(-w / 2 + (i % 2 ? h * 0.08 : 0), -h / 2 + (h * i) / 4)
        c.closePath()
        c.fillStyle = rgba(col, 0.62)
        c.fill()
        c.save()
        c.clip()
        c.strokeStyle = 'rgba(255,255,255,0.35)'
        c.lineWidth = h * 0.12
        for (let s = -w; s < w; s += h * 0.45) {
          c.beginPath()
          c.moveTo(s, -h)
          c.lineTo(s + h, h)
          c.stroke()
        }
        c.restore()
        c.restore()
      }
      const V = m.P
      const slots: Array<[number, number, number, number, number]> = V
        ? [
          [0.5, 0.36, 0.72, 0.5, -0.04],
          [0.27, 0.74, 0.42, 0.3, 0.07],
          [0.73, 0.76, 0.42, 0.3, -0.06]
        ]
        : [
          [0.33, 0.47, 0.5, 0.64, -0.04],
          [0.75, 0.3, 0.3, 0.38, 0.06],
          [0.73, 0.72, 0.3, 0.38, -0.05]
        ]
      const imgs = [m.s('img1'), m.s('img2'), m.s('img3')]
      const tapeCols = [acc, '#60A5FA', '#FBBF24']
      slots.forEach(([fx, fy, fw, fh, rot], i) => {
        const k = m.k(0.3 + i * 0.3, 0.45, E.outBack)
        if (k <= 0) return
        const w = CW * fw
        const h = CH * fh
        const b = Math.min(w, h) * 0.05
        c.save()
        c.translate(x0 + CW * fx, y0 + CH * fy)
        c.rotate(rot + (1 - clamp(k)) * 0.3)
        const s = lerp(1.25, 1, clamp(k))
        c.scale(s, s)
        c.globalAlpha *= clamp(k * 2)
        shadowRR(c, -w / 2, -h / 2, w, h, u * 0.2, '#FFFFFF', u * 1.6, u * 0.6)
        photo(c, imgs[i], -w / 2 + b, -h / 2 + b, w - b * 2, h - b * 2, 0, 20 + i * 100)
        tape(-w / 2 + w * 0.1, -h / 2 + b * 0.4, Math.min(w, h) * 0.38, -0.6, tapeCols[i])
        tape(w / 2 - w * 0.1, h / 2 - b * 0.4, Math.min(w, h) * 0.38, -0.6, tapeCols[(i + 1) % 3])
        c.restore()
      })
      // 手写标题
      const kw = m.k(1.3, 1.1, E.lin)
      if (kw > 0) {
        const fs = Math.min(CW * (V ? 0.085 : 0.06), u * (V ? 4.2 : 4))
        const tx = V ? x0 + CW * 0.08 : x0 + CW * 0.06
        const ty = V ? y0 + CH * 0.07 : y0 + CH * 0.08
        text(c, typed(m.s('text'), kw), tx, ty + fs * 0.4, { size: fs, weight: 400, fam: 'hand', color: '#2B2B33', align: 'left', maxW: CW * 0.84 })
        if (m.s('note')) text(c, m.s('note'), tx, V ? y0 + CH * 0.95 : y0 + CH * 0.93, { size: fs * 0.55, weight: 400, fam: 'hand', color: '#6B6457', align: 'left', a: clamp(kw * 1.5 - 0.5), maxW: CW * 0.6 })
      }
      // 贴纸星 + 箭头
      const ks = m.k(2.2, 0.45, E.outBack)
      if (ks > 0) {
        const sx = V ? x0 + CW * 0.86 : x0 + CW * 0.56
        const sy = V ? y0 + CH * 0.1 : y0 + CH * 0.12
        const R = Math.min(CW, CH) * 0.06
        c.save()
        c.translate(sx, sy)
        c.rotate(0.2)
        c.scale(ks, ks)
        c.fillStyle = '#FFFFFF'
        star(c, 0, 0, R * 1.18, R * 0.6)
        c.fill()
        c.fillStyle = '#FBBF24'
        star(c, 0, 0, R, R * 0.48)
        c.fill()
        c.restore()
      }
      const ka = m.k(2.4, 0.6, E.out3)
      if (ka > 0) {
        const ax0 = V ? x0 + CW * 0.86 : x0 + CW * 0.6
        const ay0 = V ? y0 + CH * 0.17 : y0 + CH * 0.2
        const ax1 = V ? x0 + CW * 0.8 : x0 + CW * 0.55
        const ay1 = V ? y0 + CH * 0.24 : y0 + CH * 0.3
        scribbleArrow(c, ax0, ay0, ax1, ay1, 0.5, ka, '#2B2B33', Math.max(2, u * 0.3))
      }
    }
  }),
  motion({
    id: 'pic-story',
    name: '快拍故事卡',
    cat: 'pic',
    sec: 8,
    build: 0.8,
    note: '仿社交 App「快拍 / 故事」的竖版卡：顶部一排分段进度条依次走满，左上是带渐变彩环的圆头像、昵称和「2 小时前」，每段切换一张图（带轻推镜和交叉淡化），底部是当前这一段的文案和一枚「发送消息」输入框。日常分享、一天的记录、种草合集、店铺上新、「跟我过一天」',
    params: [P.image('img1', '图 1'), P.image('img2', '图 2'), P.image('img3', '图 3'), P.image('avatar', '头像'), P.text('name', '昵称', 'xiaoman.daily'), P.text('when', '时间', '2 小时前'), P.text('caps', '文案（| 分隔）', '早上七点的菜市场|给自己做了一份早午餐|下午去公园晒太阳'), P.num('seg', '每段时长', 2.2, 0.8, 6, 0.1, '秒'), PY(0.5), P.accent('#F43F5E')],
    draw(m) {
      const { c, T, t } = m
      const acc = m.col('accent', '#F43F5E')
      const u = U(m)
      const z = zone(m)
      const cy = Y(m, 0.5)
      const k0 = m.k(0, 0.55, E.out4)
      if (k0 <= 0) return
      const H = m.h * (m.P ? 0.74 : 0.86)
      const W = Math.min(H * 0.5625, z.W * 0.94)
      const HH = W / 0.5625
      const x0 = z.cx - W / 2
      const y0 = cy - HH / 2
      const r = W * 0.05
      const imgs = [m.s('img1'), m.s('img2'), m.s('img3')]
      const caps = m.s('caps').split('|').map((s) => s.trim())
      const seg = clamp(m.n('seg', 2.2), 0.5, 10)
      const el = Math.max(0, T - 0.4)
      const idx = Math.min(2, Math.floor(el / seg))
      const sk = idx >= 2 ? clamp((el - 2 * seg) / seg) : clamp((el - idx * seg) / seg)
      c.save()
      c.globalAlpha *= k0
      c.translate(0, (1 - k0) * u * 6)
      shadowRR(c, x0, y0, W, HH, r, '#000000', u * 4, u * 1.5)
      for (let i = Math.max(0, idx - 1); i <= idx; i++) {
        const a = i === idx ? clamp((el - i * seg) / 0.35) : 1
        if (i < idx || a > 0) {
          c.save()
          c.globalAlpha *= i === idx ? a : 1
          kenburns(c, imgs[i], x0, y0, W, HH, r, 1.12 + clamp((el - i * seg) / seg) * 0.06, 0, -0.2, 200 + i * 60)
          c.restore()
        }
      }
      c.save()
      rr(c, x0, y0, W, HH, r)
      c.clip()
      c.fillStyle = lin(c, 0, y0, 0, y0 + HH * 0.2, ['rgba(0,0,0,0.5)', 'rgba(0,0,0,0)'])
      c.fillRect(x0, y0, W, HH * 0.2)
      c.fillStyle = lin(c, 0, y0 + HH * 0.6, 0, y0 + HH, ['rgba(0,0,0,0)', 'rgba(0,0,0,0.72)'])
      c.fillRect(x0, y0 + HH * 0.6, W, HH * 0.4)
      c.restore()
      // 进度条
      const pad = W * 0.04
      const bw = (W - pad * 2 - u * 0.8 * 2) / 3
      const bh = Math.max(2, W * 0.008)
      for (let i = 0; i < 3; i++) {
        const bx = x0 + pad + i * (bw + u * 0.8)
        const by = y0 + pad
        fillRR(c, bx, by, bw, bh, bh / 2, 'rgba(255,255,255,0.35)')
        const f = i < idx ? 1 : i === idx ? sk : 0
        if (f > 0) fillRR(c, bx, by, bw * f, bh, bh / 2, '#FFFFFF')
      }
      // 头像 + 昵称
      const ar = W * 0.055
      const ax = x0 + pad + ar
      const ay = y0 + pad + bh + u * 1.2 + ar
      c.save()
      c.lineWidth = Math.max(2, ar * 0.16)
      c.strokeStyle = lin(c, ax - ar, ay + ar, ax + ar, ay - ar, ['#F59E0B', acc, '#A855F7'])
      c.beginPath()
      c.arc(ax, ay, ar * 1.12, 0, Math.PI * 2)
      c.stroke()
      c.restore()
      photoCircle(c, m.s('avatar'), ax, ay, ar * 0.95, 30)
      const ns = Math.max(u * 1.9, W * 0.048)
      const nw = text(c, m.s('name'), ax + ar * 1.6, ay, { size: ns, weight: 800, fam: 'sans', color: '#FFFFFF', align: 'left', shadow: HALO, blur: u, maxW: W * 0.5 })
      if (m.s('when')) text(c, m.s('when'), ax + ar * 1.6 + nw + ns * 0.6, ay, { size: ns * 0.82, weight: 600, fam: 'sans', color: 'rgba(255,255,255,0.75)', align: 'left', shadow: HALO, blur: u })
      // 文案（切换时淡入）
      const cap = caps[idx] ?? ''
      const ca = clamp((el - idx * seg) / 0.4)
      const cs = Math.max(u * 2.2, W * 0.062)
      if (cap) para(c, cap, z.cx, y0 + HH * 0.78 + (1 - ca) * u * 1.5, { size: cs, weight: 900, fam: 'sans', maxW: W * 0.84, lh: 1.25, lines: 2, color: '#FFFFFF', align: 'center', a: ca })
      // 输入框
      const ih = W * 0.11
      const iy = y0 + HH - pad - ih
      strokeRR(c, x0 + pad, iy, W - pad * 2 - ih * 1.2, ih, ih / 2, 'rgba(255,255,255,0.7)', Math.max(1.5, u * 0.2))
      text(c, '发送消息', x0 + pad + ih * 0.5, iy + ih / 2, { size: ih * 0.36, weight: 600, fam: 'sans', color: 'rgba(255,255,255,0.8)', align: 'left' })
      const hb = 1 + Math.max(0, Math.sin(t * 3)) * 0.08
      c.save()
      c.translate(x0 + W - pad - ih * 0.5, iy + ih / 2)
      c.scale(hb, hb)
      icon(c, 'heart', 0, 0, ih * 0.62, '#FFFFFF', { lw: 2.2 })
      c.restore()
      c.restore()
    }
  }),
  motion({
    id: 'pic-stat',
    name: '图片数据卡',
    cat: 'pic',
    sec: 6,
    build: 2.0,
    note: '照片做底的大数据卡：照片铺满卡面并推镜，左下角一块深色玻璃面板滑入，面板里一个超大数字从 0 滚到目标值（支持 ¥ / % / 万 等前后缀），下方是指标名、一条强调色进度条走到设定比例，以及一行对比小字（带上升 / 下降箭头）。成绩汇报、销量 / 粉丝里程碑、案例效果、体检 / 减脂数据、「一年攒了多少钱」',
    params: [P.image('img', '照片'), P.text('num', '数字', '128万'), P.text('text', '指标名', '全网播放量'), P.num('pct', '进度', 78, 0, 100, 1, '%'), P.text('sub', '对比小字', '比上月 +36%'), P.flag('down', '下降', false), PY(0.48), P.accent('#22C55E')],
    draw(m) {
      const { c, t } = m
      const acc = m.col('accent', '#22C55E')
      const u = U(m)
      const z = zone(m)
      const cy = Y(m, 0.48)
      const k0 = m.k(0, 0.6, E.out3)
      if (k0 <= 0) return
      const W = m.P ? z.W * 0.92 : Math.min(z.W * 0.6, m.h * 0.7 * 1.5)
      const H = m.P ? W * 1.25 : W / 1.5
      const x0 = z.cx - W / 2
      const y0 = cy - H / 2
      c.save()
      c.globalAlpha *= k0
      c.translate(0, (1 - k0) * u * 3)
      shadowRR(c, x0, y0, W, H, u * 1.4, '#000000', u * 3.5, u * 1.2)
      kenburns(c, m.s('img'), x0, y0, W, H, u * 1.4, 1.1 + t * 0.006, 0.3, -0.2, 160)
      c.restore()
      const kp = m.k(0.4, 0.6, E.out4)
      if (kp <= 0) return
      const pw = W * (m.P ? 0.84 : 0.5)
      const ph = pw * (m.P ? 0.62 : 0.66)
      const px = x0 + W * 0.05 - (1 - kp) * u * 6
      const py = y0 + H - ph - W * 0.05
      c.save()
      c.globalAlpha *= kp
      glass(c, px, py, pw, ph, u * 1.4, { a: 0.78 })
      const pad = pw * 0.08
      const kn = m.k(0.6, 1.4, E.out3)
      const ns = Math.min(pw * 0.26, u * (m.P ? 9 : 8))
      text(c, countUp(m.s('num'), kn), px + pad, py + pad + ns * 0.5, { size: ns, weight: 900, fam: 'num', color: '#FFFFFF', align: 'left', maxW: pw - pad * 2 })
      const ls = Math.max(u * 2.2, pw * 0.075)
      text(c, m.s('text'), px + pad, py + pad + ns * 1.25, { size: ls, weight: 700, fam: 'sans', color: 'rgba(255,255,255,0.82)', align: 'left', maxW: pw - pad * 2 })
      const by = py + pad + ns * 1.25 + ls * 1.3
      const bw = pw - pad * 2
      const bh = Math.max(4, u * 0.7)
      fillRR(c, px + pad, by, bw, bh, bh / 2, 'rgba(255,255,255,0.18)')
      const kb = m.k(0.9, 1.2, E.out3)
      const pct = clamp(m.n('pct', 78) / 100)
      if (kb > 0) {
        fillRR(c, px + pad, by, bw * pct * kb, bh, bh / 2, lin(c, px + pad, 0, px + pad + bw, 0, [mixColor(acc, '#FFFFFF', 0.35), acc]))
        dot(c, px + pad + bw * pct * kb, by + bh / 2, bh * 1.1, '#FFFFFF')
      }
      const ks = m.k(1.6, 0.5, E.out3)
      if (ks > 0 && m.s('sub')) {
        const dn = m.b('down')
        const col = dn ? '#F87171' : acc
        const ss = ls * 0.9
        const sy = by + bh + ss * 1.3
        icon(c, dn ? 'trending-down' : 'trending-up', px + pad + ss * 0.6, sy, ss * 1.1, col, { lw: 2.4, a: ks })
        text(c, m.s('sub'), px + pad + ss * 1.6, sy, { size: ss, weight: 800, fam: 'sans', color: col, align: 'left', a: ks, maxW: bw - ss * 1.6 })
      }
      c.restore()
    }
  })
  // C-NEXT
]

export const PIC: MotionAssetDef[] = [...PIC_A, ...PIC_B, ...PIC_C]
