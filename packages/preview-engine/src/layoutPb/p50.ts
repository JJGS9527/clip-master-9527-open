/**
 * 排版 · 口播出镜 P50（「排版参考1/排版2/九宫格短视频模板设计合集.png」：9 款口播布局——圆形人像 + 斜放双标签 + 配图字幕、
 * 读书分享（录制标 + 编号条 + 书封手写）、大圆人像穿搭（手写 + 三图标签）、城市随拍（竖图 + 手写 + 定位 + 三图条）、
 * 异形人像三步清单、圆形人像推荐电影（斜放海报 + 三胶囊 + 金句）、人像三图旅行清单、职场干货（引号框 + 三格图标）、
 * 生活很简单（黄标签 + 白卡金句 + 配图手写））。
 * 图集每张卡左上角的「NN/09」页码是图集自己的，不画；版面整张卡都算（页码那一截当顶上留白）。参考里的地名都换成了通用说法。
 *
 * 版面：每格放大 2 倍（_tmp_pb/p50/cNN.png，kb48/boxes48.json 量的框），量法见 talkKit.ts。
 * 这 9 张都接近 9:16：01–06 略宽（9:16 下按宽撑满，多出来一点高按 gy 插缝），07–09 略瘦（按高撑满，左右按 fx 拉开）；
 * 横屏 / 方屏是居中一栏。
 */
import { TAU, clamp, rgba, rrSub } from '../stickerPack/kit'
import { type TS, brushBlock, eo, line, swash } from './els'
import {
  HEI,
  type BM,
  type G,
  type Glyph,
  type O,
  ap,
  bc,
  bcircle,
  bob,
  card,
  cellBox,
  cellPath,
  cellRing,
  fillIco,
  glyph,
  lightBg,
  listOf,
  mod,
  navyBg,
  pairsOf,
  pcol,
  pnum,
  pop,
  rise,
  slideIn,
  slot,
  talk,
  waves
} from './talkKit'
import { HAND, arcFade, arrowQ, block, brushTag, disc, face, frames, heartO, quoteMk, shade, span, tall, tilt, trail, widest } from './talkB2'

/** 一团柔光（参考坐标 rx, ry，半径 rr 参考像素）：lightBg 只有一种光晕色，别的颜色走这个 */
function soft(o: O, B: BM, rx: number, ry: number, rr: number, col: string, a: number): void {
  const c = o.c
  const [x, y] = B.p(rx, ry)
  const R = Math.max(1, B.d(rr))
  const gr = c.createRadialGradient(x, y, 0, x, y, R)
  gr.addColorStop(0, rgba(col, a))
  gr.addColorStop(0.55, rgba(col, a * 0.45))
  gr.addColorStop(1, rgba(col, 0))
  c.fillStyle = gr
  c.fillRect(0, 0, o.w, o.h)
}

/** 第 i 格下沿渐隐进底色（深色底上的人像：衣服下摆融进背景）：len 渐隐高度（像素），a 最深处不透明度 */
function fadeBottom(o: O, i: number, len: number, col: string, a: number): void {
  const q = o.cells[i]
  if (!q || len <= 0 || a <= 0) return
  const c = o.c
  const y1 = q.y + q.h
  const gr = c.createLinearGradient(0, y1 - len, 0, y1)
  gr.addColorStop(0, rgba(col, 0))
  gr.addColorStop(0.6, rgba(col, a * 0.55))
  gr.addColorStop(1, rgba(col, a))
  c.save()
  c.beginPath()
  cellPath(o, i)
  c.clip()
  c.fillStyle = gr
  c.fillRect(q.x - 2, y1 - len, q.w + 4, len + 2)
  c.restore()
}

/** 圆弧（角度制，0° = 正右、顺时针为正）：按 k 从 a0 画向 a1，圆头 */
function arcSeg(g: G, x: number, y: number, r: number, a0: number, a1: number, col: string | CanvasGradient, lw: number, k = 1): void {
  if (k <= 0 || r <= 0 || lw <= 0) return
  const c = g.c
  const s = (a0 * Math.PI) / 180
  const e = s + (((a1 - a0) * Math.PI) / 180) * clamp(k, 0, 1)
  c.save()
  c.beginPath()
  c.arc(x, y, r, s, e, a1 < a0)
  c.lineCap = 'round'
  c.strokeStyle = col
  c.lineWidth = lw
  c.stroke()
  c.restore()
}

/** 斜放的圆角标签（以 cx, cy 为中心转 deg 度，字居中）：fill 实色或 [左, 右] 两色横向渐变；弹出来 */
function tiltPill(g: G, cx: number, cy: number, w: number, h: number, r: number, deg: number, fill: string | [string, string], sh: string, s: string, ts: TS, k: number): void {
  if (!s || k <= 0) return
  pop(g, k, cx, cy, () =>
    tilt(g, cx, cy, deg, () => {
      let f: string | CanvasGradient = typeof fill === 'string' ? fill : fill[0]
      if (typeof fill !== 'string') {
        const gr = g.c.createLinearGradient(-w / 2, 0, w / 2, 0)
        gr.addColorStop(0, fill[0])
        gr.addColorStop(1, fill[1])
        f = gr
      }
      shade(g, sh, h * 0.3, h * 0.08, () => block(g, -w / 2, -h / 2, w, h, r, f))
      line(g, s, 0, h * 0.02, { ...ts, align: 'center', maxW: w - h * 0.5 })
    })
  )
}

/** 笔刷底的一行字（以 x, y = 字的左端中线为轴转 deg 度）：笔刷比字左宽 padL、右宽 padR，高 h（像素）；刷开再写字 */
function brushLine(g: G, x: number, y: number, deg: number, s: string, ts: TS, col: string, padL: number, padR: number, h: number, k: number, seed: number): void {
  if (!s || k <= 0) return
  const w = widest(g, [s], ts)
  tilt(g, x, y, deg, () => {
    brushBlock(g, -padL, -h / 2, w + padL + padR, h, col, eo(clamp(k * 1.3, 0, 1)), seed)
    line(g, s, 0, 0, { ...ts, align: 'left' }, clamp(k * 1.4 - 0.3, 0, 1))
  })
}

/** 手写标题下面那两笔（长一笔 + 错开的短一笔）：a / b = 两笔起止点（参考像素），w1 / w2 笔宽（参考像素） */
function twoLines(g: G, B: BM, a: [number, number, number, number], b: [number, number, number, number], col: string, w1: number, w2: number, k: number): void {
  if (k <= 0) return
  swash(g, B.x(a[0]), B.y(a[1]), B.x(a[2]), B.y(a[3]), col, clamp(k * 1.6, 0, 1), B.k(w1), 0.12)
  swash(g, B.x(b[0]), B.y(b[1]), B.x(b[2]), B.y(b[3]), col, clamp(k * 1.6 - 0.6, 0, 1), B.k(w2), 0.12)
}

/** 细线（按 k 从 x0 画向 x1）：col 实色或渐变，lw 像素 */
function hair(g: G, x0: number, y0: number, x1: number, y1: number, col: string | CanvasGradient, lw: number, k = 1): void {
  if (k <= 0) return
  const c = g.c
  const e = clamp(k, 0, 1)
  c.save()
  c.strokeStyle = col
  c.lineWidth = Math.max(1, lw)
  c.lineCap = 'round'
  c.beginPath()
  c.moveTo(x0, y0)
  c.lineTo(x0 + (x1 - x0) * e, y0 + (y1 - y0) * e)
  c.stroke()
  c.restore()
}

/** 右箭头「›」：中心 x, y、半高 s（像素） */
function chev(g: G, x: number, y: number, s: number, col: string, lw: number): void {
  const c = g.c
  c.save()
  c.strokeStyle = col
  c.lineWidth = Math.max(1, lw)
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.beginPath()
  c.moveTo(x - s * 0.42, y - s)
  c.lineTo(x + s * 0.42, y)
  c.lineTo(x - s * 0.42, y + s)
  c.stroke()
  c.restore()
}

/** 实心灯泡（上面三道光）：中心 x, y、半径 r（像素） */
function bulbIco(g: G, x: number, y: number, r: number, col: string): void {
  const c = g.c
  const by = y - r * 0.12
  c.save()
  c.fillStyle = col
  c.beginPath()
  c.arc(x, by, r * 0.5, Math.PI * 0.78, Math.PI * 2.22)
  c.lineTo(x + r * 0.24, by + r * 0.62)
  c.lineTo(x - r * 0.24, by + r * 0.62)
  c.closePath()
  c.fill()
  c.beginPath()
  rrSub(c, x - r * 0.25, by + r * 0.7, r * 0.5, r * 0.13, r * 0.05)
  rrSub(c, x - r * 0.18, by + r * 0.88, r * 0.36, r * 0.12, r * 0.05)
  c.fill()
  c.strokeStyle = col
  c.lineCap = 'round'
  c.lineWidth = Math.max(1, r * 0.1)
  c.beginPath()
  for (const a of [-90, -140, -40]) {
    const t = (a * Math.PI) / 180
    c.moveTo(x + Math.cos(t) * r * 0.7, by + Math.sin(t) * r * 0.7)
    c.lineTo(x + Math.cos(t) * r * 0.92, by + Math.sin(t) * r * 0.92)
  }
  c.stroke()
  c.restore()
}

/** 实心两人（前面那个压着后面那个，中间留一道底色缝）：中心 x, y、半径 r（像素），bg = 缝的颜色 */
function duoIco(g: G, x: number, y: number, r: number, col: string, bg: string): void {
  const c = g.c
  const person = (px: number, py: number, s: number): void => {
    c.beginPath()
    c.moveTo(px + s * 0.36, py - s * 0.56)
    c.arc(px, py - s * 0.56, s * 0.36, 0, TAU)
    c.moveTo(px - s * 0.74, py + s * 0.62)
    c.quadraticCurveTo(px - s * 0.74, py - s * 0.06, px, py - s * 0.06)
    c.quadraticCurveTo(px + s * 0.74, py - s * 0.06, px + s * 0.74, py + s * 0.62)
    c.closePath()
  }
  c.save()
  c.fillStyle = col
  person(x + r * 0.34, y + r * 0.02, r * 0.74)
  c.fill()
  person(x - r * 0.24, y + r * 0.14, r * 0.84)
  c.strokeStyle = bg
  c.lineWidth = Math.max(1, r * 0.14)
  c.stroke()
  c.fill()
  c.restore()
}

/** 实心柱状 + 上升箭头：中心 x, y、半径 r（像素） */
function barsIco(g: G, x: number, y: number, r: number, col: string): void {
  const c = g.c
  c.save()
  c.fillStyle = col
  const bw = r * 0.34
  const base = y + r * 0.8
    ;[0.42, 0.72, 1.02].forEach((h, i) => {
      c.beginPath()
      rrSub(c, x - r * 0.55 + i * (bw + r * 0.14), base - h * r, bw, h * r, r * 0.05)
      c.fill()
    })
  c.strokeStyle = col
  c.lineWidth = Math.max(1, r * 0.13)
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.beginPath()
  c.moveTo(x - r * 0.88, y + r * 0.02)
  c.lineTo(x - r * 0.42, y - r * 0.38)
  c.lineTo(x - r * 0.08, y - r * 0.18)
  c.lineTo(x + r * 0.58, y - r * 0.78)
  c.stroke()
  c.beginPath()
  c.moveTo(x + r * 0.78, y - r * 0.96)
  c.lineTo(x + r * 0.3, y - r * 0.86)
  c.lineTo(x + r * 0.68, y - r * 0.48)
  c.closePath()
  c.fill()
  c.restore()
}

/** 实心飞机（机头朝 deg 方向，0 = 朝右）：中心 x, y、半长 r（像素） */
function planeIco(g: G, x: number, y: number, r: number, deg: number, col: string): void {
  tilt(g, x, y, deg, () => {
    const c = g.c
    c.save()
    c.fillStyle = col
    // 机身
    c.beginPath()
    c.moveTo(r, 0)
    c.quadraticCurveTo(r * 0.95, -r * 0.13, r * 0.62, -r * 0.13)
    c.lineTo(-r * 0.8, -r * 0.09)
    c.quadraticCurveTo(-r * 0.94, 0, -r * 0.8, r * 0.09)
    c.lineTo(r * 0.62, r * 0.13)
    c.quadraticCurveTo(r * 0.95, r * 0.13, r, 0)
    c.closePath()
    c.fill()
    // 主翼 / 尾翼（上下各一片）
    for (const sy of [-1, 1]) {
      c.beginPath()
      c.moveTo(r * 0.32, 0)
      c.lineTo(-r * 0.16, sy * r * 0.94)
      c.lineTo(-r * 0.4, sy * r * 0.94)
      c.lineTo(-r * 0.2, 0)
      c.closePath()
      c.fill()
      c.beginPath()
      c.moveTo(-r * 0.54, 0)
      c.lineTo(-r * 0.78, sy * r * 0.42)
      c.lineTo(-r * 0.92, sy * r * 0.42)
      c.lineTo(-r * 0.82, 0)
      c.closePath()
      c.fill()
    }
    c.restore()
  })
}

// ═══════════════════════════════════════════════════════════════════
// 01 圆形人像 + 双标签：浅蓝底 + 大圆人像（白环 + 外圈几段蓝 / 紫弧，轻轻摆）+ 斜放的蓝 / 白两条标签 + 小涂鸦
// + 下方宽配图（右下角深蓝两行字幕）（c01，628 × 1104）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p50-circle-share',
  name: '圆形人像·斜放双标签·配图字幕',
  board: { W: 628, H: 1104, gy: [[0, 1], [745, 1], [1104, 1]], fx: 1.1 },
  texts: [
    ['l1', '蓝标签', '今天想和大家分享'],
    ['l2', '白标签', '一个实用的小技巧'],
    ['c1', '字幕第一行', '旅行中如何拍出'],
    ['c2', '字幕第二行', '更好看的风景照？']
  ],
  rounds: [['roundSub', '配图圆角', 2.9]],
  cells: [bcircle(336.5, 346, 497, face()), bc(35, 752, 555, 305, { roundKey: 'roundSub' }, 'xy')],
  under: (o, B, g) => {
    lightBg(o, B, [[470, 130, 330, 0.85], [330, 700, 300, 0.45], [90, 1060, 260, 0.6]], '#D3E5FC', '#E2EDFC')
    soft(o, B, 640, 1090, 280, '#A9CBF6', 0.55)
    soft(o, B, 0, 20, 220, '#B6D2FA', 0.55)
    slot(o, g, 1, false, 'mountain')
  },
  over: (o, t, g, B) => {
    cellRing(o, g, 0, '#FFFFFF', B.k(15), ap(o, 0, 0.5), 'rgba(40,90,190,0.16)', B.k(10))
    frames(o, g, B, [1], 2.5, 'rgba(255,255,255,0.9)', 'rgba(30,70,150,0.16)')
    mod(o, 'arcs', '外圈弧线', () => {
      const q = o.cells[0]
      const k = ap(o, 0.1, 0.9)
      if (!q || k <= 0) return
      const cx = q.x + q.w / 2
      const cy = q.y + q.h / 2
      const R = q.w / 2 + B.d(24.5)
      const rot = g.still ? 0 : Math.sin(o.t * 0.7) * 10
      const blue = pcol(o, 'arcCol', '细弧颜色', '#2F63EE')
      const e = eo(k)
      const rad = (d: number): number => (d * Math.PI) / 180
      // 左边、右下两段细蓝弧（两头渐隐）
      arcFade(g, cx, cy, R, rad(147 + rot), rad(147 + rot + 100 * e), blue, B.d(4), 0.25, 0.25)
      arcFade(g, cx, cy, R, rad(12 + rot), rad(12 + rot + 34 * e), blue, B.d(3.5), 0.3, 0.3)
      // 顶上一段深蓝 + 一段紫（紫的从深到浅）
      arcSeg(g, cx, cy, R, -93 + rot, -60 + rot, pcol(o, 'arcTop', '顶部弧颜色', '#15306F'), B.d(5), k)
      const p0 = rad(-58 + rot)
      const p1 = rad(-24 + rot)
      const gr = o.c.createLinearGradient(cx + Math.cos(p0) * R, cy + Math.sin(p0) * R, cx + Math.cos(p1) * R, cy + Math.sin(p1) * R)
      gr.addColorStop(0, pcol(o, 'arcPurple', '紫弧颜色', '#6E58F2'))
      gr.addColorStop(1, '#A393FC')
      arcSeg(g, cx, cy, R, -58 + rot, -24 + rot, gr, B.d(8), clamp(k * 1.5 - 0.4, 0, 1))
    })
    mod(o, 'tags', '斜放双标签', () => {
      const ink = pcol(o, 'ink', '白标签字色', '#151B34')
      const ts2 = HEI(B.k(42), ink, 800, { maxW: B.d(440), ls: 0.04 })
      const ts1 = HEI(B.k(42), '#FFFFFF', 800, { maxW: B.d(440), ls: 0.04 })
      const s1 = t('l1')
      const s2 = t('l2')
      // 白标签在下、蓝标签压在上面
      const w2 = Math.max(B.d(300), widest(g, [s2], ts2) + B.d(80))
      tiltPill(g, B.x(301.5), B.y(672.5), w2, B.d(80), B.d(18), -4.3, pcol(o, 'whiteCol', '白标签颜色', '#FFFFFF'), 'rgba(30,60,130,0.14)', s2, ts2, ap(o, 0.4, 0.5))
      const w1 = Math.max(B.d(300), widest(g, [s1], ts1) + B.d(84))
      const b = pcol(o, 'blueCol', '蓝标签颜色', '#3C70FB')
      tiltPill(g, B.x(250), B.y(592.5), w1, B.d(84), B.d(20), -4.3, [b, '#4E82FD'], 'rgba(40,90,230,0.3)', s1, ts1, ap(o, 0.25, 0.5))
    })
    mod(o, 'doodle', '小涂鸦', () => {
      const ink = pcol(o, 'doodleCol', '涂鸦颜色', '#1A2240')
      const k = ap(o, 0.75, 0.6)
      if (k <= 0) return
      const P = (x: number, y: number): [number, number] => [B.x(x), B.y(y)]
      const lw = B.d(4.2)
      trail(g, [P(546, 597), P(543, 583), P(554, 572), P(567, 576), P(573, 589), P(569, 598)], ink, lw, clamp(k * 2, 0, 1))
      trail(g, [P(558, 601), P(550, 615), P(540, 627), P(531, 631)], ink, lw, clamp(k * 2 - 0.6, 0, 1))
      trail(g, [P(560, 606), P(567, 613), P(573, 623)], ink, lw, clamp(k * 2 - 1, 0, 1))
    })
    mod(o, 'cap', '配图字幕', () => {
      const q = cellBox(o, 1)
      const rows = [t('c1'), t('c2')].filter(Boolean)
      if (!q || !rows.length) return
      const ts = HEI(B.k(28), pcol(o, 'capInk', '字幕字色', '#FFFFFF'), 600, { align: 'left', maxW: B.d(380) })
      const w = Math.max(B.d(220), widest(g, rows, ts) + B.d(70))
      const h = B.d(rows.length > 1 ? 113 : 70)
      const x1 = q[0] + q[2] + B.d(4)
      const y1 = q[1] + q[3] - B.d(5)
      slideIn(g, ap(o, 0.55, 0.5), B.d(24), () => {
        shade(g, 'rgba(0,20,60,0.3)', B.d(10), B.d(3), () => block(g, x1 - w, y1 - h, w, h, B.d(22), rgba(pcol(o, 'capCol', '字幕底颜色', '#092860'), 0.95)))
        rows.forEach((s, i) => line(g, s, x1 - w + B.d(36), y1 - h + B.d(rows.length > 1 ? 34 + i * 44 : 35), ts))
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 02 读书分享：近黑底 + 左上人像（下沿融进底色）+ 右边三行白色大字 + 黄色两笔 + 右上闪烁的 REC
// + 三条深灰编号条（白圆橙字）+ 左下书封配图（细框）+ 白色手写两行 + 弯箭头（c02，624 × 1104）
// ═══════════════════════════════════════════════════════════════════

const ROW02 = [574, 658, 743]

talk({
  id: 'p50-book-talk',
  name: '读书分享·录制标·编号条·书封手写',
  board: { W: 624, H: 1104, gy: [[0, 1], [525, 1], [1104, 1]], fx: 1.1 },
  texts: [
    ['rec', '录制标', 'REC'],
    ['title', '标题（| 分行）', '这本书|为什么|值得一读？'],
    ['items', '三条（| 分隔）', '独特的叙事视角|深刻的社会思考|触动人心的细节'],
    ['h1', '手写第一行', '一本让你'],
    ['h2', '手写第二行', '重新思考生活的书']
  ],
  rounds: [
    ['roundMain', '人像圆角', 2.6],
    ['roundSub', '书封圆角', 2.6]
  ],
  cells: [bc(34, 113, 354, 400, face({ roundKey: 'roundMain' }), 'y'), bc(36, 820, 205, 246, { roundKey: 'roundSub' }, 'y')],
  under: (o, B, g) => {
    navyBg(o, B, [], '#10141A', '#11151C')
    slot(o, g, 1, true, 'book')
  },
  over: (o, t, g, B) => {
    fadeBottom(o, 0, B.d(130), '#10141A', pnum(o, 'fade', '人像下沿渐隐', 0.85, 0, 1, 0.01))
    cellRing(o, g, 0, 'rgba(255,255,255,0.2)', B.k(2), ap(o, 0, 0.5))
    cellRing(o, g, 1, 'rgba(220,226,238,0.55)', B.k(2.4), ap(o, 0.5, 0.5))
    mod(o, 'rec', '录制标', () => {
      const k = ap(o, 0.05, 0.4)
      const s = t('rec')
      if (!s || k <= 0) return
      const blink = g.still ? 1 : 0.35 + 0.65 * (0.5 + 0.5 * Math.cos((o.t * TAU) / 1.4))
      const c = o.c
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1) * blink
      disc(g, B.x(514), B.y(55), B.d(7.5), pcol(o, 'recCol', '录制点颜色', '#F04545'))
      c.restore()
      line(g, s, B.x(532), B.y(55.5), HEI(B.k(26), '#FFFFFF', 600, { align: 'left', maxW: B.d(90) }), k)
    })
    mod(o, 'title', '标题', () => {
      const ts = HEI(B.k(41), pcol(o, 'ink', '字色', '#FFFFFF'), 800, { align: 'left', maxW: B.d(200) })
      listOf(t('title'))
        .slice(0, 3)
        .forEach((s, i) => rise(g, ap(o, 0.15 + i * 0.12, 0.5), B.d(12), () => line(g, s, B.x(417), B.y(246 + i * 60.75), ts)))
      twoLines(g, B, [418, 413, 568, 404], [472, 428, 530, 422], pcol(o, 'lineCol', '下划线颜色', '#F5DA2C'), 6.5, 5.5, ap(o, 0.55, 0.5))
    })
    mod(o, 'list', '编号条', () => {
      const [x0, w] = span(B, 37, 582, 1.1)
      const ts = HEI(B.k(28), pcol(o, 'itemCol', '条目字色', '#ECEEF2'), 500, { align: 'left', maxW: w - B.d(130) })
      const nts = HEI(B.k(30), pcol(o, 'numCol', '编号颜色', '#F2A922'), 700)
      listOf(t('items'))
        .slice(0, ROW02.length)
        .forEach((s, i) => {
          const y = B.y(ROW02[i])
          slideIn(g, ap(o, 0.3 + i * 0.12, 0.5), -B.d(24), () => {
            const gr = o.c.createLinearGradient(x0, 0, x0 + w, 0)
            gr.addColorStop(0, 'rgba(60,66,80,0.92)')
            gr.addColorStop(1, 'rgba(40,45,56,0.92)')
            block(g, x0, y - B.d(37), w, B.d(74), B.d(24), gr)
            disc(g, x0 + B.d(54.5), y, B.d(24.5), '#FFFFFF', String(i + 1), nts)
            line(g, s, x0 + B.d(103), y + B.d(1), ts)
          })
        })
    })
    mod(o, 'hand', '手写', () => {
      const col = pcol(o, 'handCol', '手写颜色', '#FFFFFF')
      const k = ap(o, 0.7, 0.8)
      const ts = HAND(B.k(35), col, { align: 'left', bold: 0.02, maxW: B.d(300) })
      tilt(g, B.x(289), B.y(907), -3, () => line(g, t('h1'), 0, 0, ts, k))
      tilt(g, B.x(291), B.y(951), -5, () => line(g, t('h2'), 0, 0, ts, clamp(k * 1.5 - 0.4, 0, 1)))
      arrowQ(g, B.x(352), B.y(1012), B.x(392), B.y(1024), B.x(430), B.y(990), col, B.d(2.6), ap(o, 1.2, 0.5))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 03 穿搭分享：浅蓝白底 + 右上大圆人像 + 左上手写「今日 / 穿搭分享」（描边心 + 弯箭头）+ 竖排三个关键词（斜线隔开）
// + 下面三张竖配图（底部小尖角指着白色标签）（c03，624 × 1104）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p50-outfit-circle',
  name: '大圆人像·穿搭手写·三图标签',
  board: { W: 624, H: 1104, gy: [[0, 1], [575, 1], [1104, 1]], fx: 1.08 },
  texts: [
    ['h1', '手写第一行', '今日'],
    ['h2', '手写第二行', '穿搭分享'],
    ['tags', '竖排关键词（| 分隔）', '简约|百搭|日常'],
    ['labels', '三个标签（| 分隔）', '整体造型|细节搭配|鞋子选择']
  ],
  rounds: [['roundSub', '配图圆角', 2.6]],
  cells: [
    bcircle(391, 314.5, 460, face()),
    bc(36, 588, 174, 359, { roundKey: 'roundSub' }, 'y'),
    bc(228, 588, 177, 359, { roundKey: 'roundSub' }, 'y'),
    bc(424, 588, 176, 359, { roundKey: 'roundSub' }, 'y')
  ],
  under: (o, B, g) => {
    lightBg(o, B, [[110, 320, 260, 0.6], [300, 1040, 330, 0.6]], '#EEF4FC', '#E3ECF7')
    const icons: Glyph[] = ['dress', 'shirt', 'shoe']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, t, g, B) => {
    const ink = pcol(o, 'ink', '字色', '#1E2A48')
    cellRing(o, g, 0, 'rgba(255,255,255,0.75)', B.k(3), ap(o, 0, 0.5), 'rgba(60,90,150,0.14)', B.k(10))
    frames(o, g, B, [1, 2, 3], 2, 'rgba(255,255,255,0.85)', 'rgba(40,60,100,0.12)')
    mod(o, 'hand', '手写标题', () => {
      const k = ap(o, 0.15, 0.8)
      const ts = HAND(B.k(36), ink, { align: 'center', bold: 0.02, maxW: B.d(200) })
      tilt(g, B.x(92), B.y(168), -4, () => line(g, t('h1'), 0, 0, ts, k))
      tilt(g, B.x(133), B.y(212), -6, () => line(g, t('h2'), 0, 0, ts, clamp(k * 1.5 - 0.4, 0, 1)))
      heartO(g, B.x(186), B.y(148), B.d(12), ink, B.d(2.8), 8, ap(o, 0.6, 0.4))
      arrowQ(g, B.x(95), B.y(266), B.x(132), B.y(284), B.x(166), B.y(242), ink, B.d(2.6), ap(o, 0.8, 0.5))
    })
    mod(o, 'tags', '竖排关键词', () => {
      const col = pcol(o, 'tagCol', '关键词颜色', '#2B3550')
      const ts = HEI(B.k(26), col, 500, { align: 'left', maxW: B.d(110) })
      const sl = HEI(B.k(26), col, 300, { align: 'center' })
      const items = listOf(t('tags')).slice(0, 3)
      items.forEach((s, i) => {
        const y = B.y(355 + i * 82.5)
        rise(g, ap(o, 0.35 + i * 0.12, 0.45), B.d(10), () => {
          line(g, s, B.x(50), y, ts)
          if (i < items.length - 1) line(g, '/', B.x(62), y + B.d(41), sl)
        })
      })
    })
    mod(o, 'labels', '配图标签', () => {
      const ts = HEI(B.k(25), pcol(o, 'labelInk', '标签字色', '#1E2638'), 800, { align: 'center', maxW: B.d(150) })
      const fill = pcol(o, 'labelCol', '标签底色', '#FFFFFF')
      listOf(t('labels'))
        .slice(0, 3)
        .forEach((s, j) => {
          const q = cellBox(o, j + 1)
          if (!q || !s) return
          const cx = q[0] + q[2] / 2
          const yb = q[1] + q[3]
          const k = ap(o, 0.45 + j * 0.12, 0.45)
          if (k <= 0) return
          // 配图底下的小尖角（指着标签）
          const c = o.c
          c.save()
          c.globalAlpha *= clamp(k * 1.5, 0, 1)
          c.beginPath()
          c.moveTo(cx - B.d(9), yb - B.d(1))
          c.lineTo(cx + B.d(9), yb - B.d(1))
          c.lineTo(cx, yb + B.d(16))
          c.closePath()
          c.fillStyle = 'rgba(255,255,255,0.85)'
          c.fill()
          c.restore()
          const w = Math.max(B.d(120), widest(g, [s], ts) + B.d(40))
          const h = B.d(47)
          const cy = yb + B.d(53)
          pop(g, k, cx, cy, () => {
            shade(g, 'rgba(40,70,130,0.14)', B.d(10), B.d(3), () => block(g, cx - w / 2, cy - h / 2, w, h, h / 2, fill))
            line(g, s, cx, cy + B.d(1), ts)
          })
        })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 04 城市随拍：深色底 + 左上竖人像 + 右边竖配图（两张下沿都融进底色）+ 白色手写两行 + 黄色两笔 + 定位一行
// + 底部深色圆角条（三张配图 + 右侧「›」）（c04，628 × 1092）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p50-city-walk',
  name: '城市随拍·竖图手写·定位·三图条',
  board: { W: 628, H: 1092, gy: [[0, 1], [690, 1], [1092, 1]], fx: 1.08 },
  texts: [
    ['h1', '手写第一行', '这座城市'],
    ['h2', '手写第二行', '真的很美'],
    ['loc', '定位', '城市 · 江边']
  ],
  rounds: [
    ['roundMain', '人像圆角', 2.6],
    ['roundSub', '配图圆角', 2.4]
  ],
  cells: [
    bc(33, 104, 367, 562, tall({ roundKey: 'roundMain' }), 'y'),
    bc(410, 157, 182, 323, { roundKey: 'roundSub' }, 'y'),
    bc(48, 790, 162, 210, { roundKey: 'roundSub' }, 'y'),
    bc(227, 790, 165, 210, { roundKey: 'roundSub' }, 'y'),
    bc(409, 790, 164, 210, { roundKey: 'roundSub' }, 'y')
  ],
  under: (o, B, g) => {
    navyBg(o, B, [[300, 380, 320, 0.12]], '#0E1A27', '#0B0D12', '#2A3C55')
    const [x0, w] = span(B, 32, 593, 1.08)
    card(g, x0, B.y(768), w, B.y(1020) - B.y(768), B.k(22), { fill: 'rgba(255,255,255,0.06)', edge: 'rgba(255,255,255,0.2)', edgeW: 0.25, shadow: 'rgba(0,0,0,0.35)', blur: 2, oy: 0.5 }, ap(o, 0.2, 0.5))
    const icons: Glyph[] = ['peaks', 'home', 'waves', 'image']
    icons.forEach((ic, j) => slot(o, g, j + 1, true, ic))
  },
  over: (o, t, g, B) => {
    const fa = pnum(o, 'fade', '图片下沿渐隐', 0.85, 0, 1, 0.01)
    fadeBottom(o, 0, B.d(150), '#0D131A', fa)
    fadeBottom(o, 1, B.d(80), '#0D131A', fa * 0.8)
    frames(o, g, B, [2, 3, 4], 1.5, 'rgba(255,255,255,0.18)', '')
    mod(o, 'hand', '手写', () => {
      const col = pcol(o, 'handCol', '手写颜色', '#FFFFFF')
      const k = ap(o, 0.3, 0.8)
      const ts = HAND(B.k(46), col, { align: 'center', bold: 0.03, shadow: 'rgba(0,0,0,0.45)', maxW: B.d(240) })
      tilt(g, B.x(480), B.y(521), -6, () => line(g, t('h1'), 0, 0, ts, k))
      tilt(g, B.x(488), B.y(576), -6, () => line(g, t('h2'), 0, 0, ts, clamp(k * 1.5 - 0.4, 0, 1)))
      twoLines(g, B, [410, 629, 575, 606], [446, 643, 540, 629], pcol(o, 'lineCol', '下划线颜色', '#F4DC2B'), 6.5, 5, ap(o, 0.9, 0.5))
    })
    mod(o, 'loc', '定位', () => {
      const s = t('loc')
      const k = ap(o, 0.45, 0.5)
      if (!s || k <= 0) return
      const col = pcol(o, 'locCol', '定位颜色', '#FFFFFF')
      slideIn(g, k, -B.d(20), () => {
        fillIco(g, 'pin', B.x(58), B.y(718), B.k(17), col)
        line(g, s, B.x(96), B.y(719), HEI(B.k(29), col, 700, { align: 'left', maxW: B.d(420) }))
      })
    })
    mod(o, 'more', '右侧箭头', () => {
      const k = ap(o, 0.7, 0.4)
      if (k <= 0) return
      const c = o.c
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      chev(g, B.x(601) + bob(o, 1.6, 0, B.d(2.5)), B.y(895), B.d(15), 'rgba(220,226,236,0.7)', B.d(3))
      c.restore()
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 05 三步清单：米白底 + 异形（椭圆）人像 + 右边一块米色色块 + 黄笔刷「三步」+ 两行黑色大字（第二行垫淡蓝笔刷）
// + 三条深蓝圆底白图标 + 标题 / 灰色说明（中间细分隔线）（c05，624 × 1092）
// ═══════════════════════════════════════════════════════════════════

const ROW05 = [685, 815, 945]
const ICO05: Glyph[] = ['target', 'list', 'checkbox']

talk({
  id: 'p50-three-steps',
  name: '异形人像·三步·图标清单',
  board: { W: 624, H: 1092, gy: [[0, 1], [620, 1], [1092, 1]], fx: 1.08 },
  texts: [
    ['tag', '黄笔刷', '三步'],
    ['t1', '标题第一行', '提升你的'],
    ['t2', '标题第二行', '时间管理能力'],
    ['items', '三条（| 分隔，每条「标题 说明」）', '设定目标 明确方向，减少内耗|拆分任务 从小到大，逐步完成|持续行动 养成习惯，积累成果']
  ],
  cells: [{ ...bc(52, 78, 448, 420, face()), oval: [276, 288, 224, 210] }],
  under: (o, B) => {
    lightBg(o, B, [], '#F8F6F5', '#F8F7F6')
    // 人像右后方那块米色色块 + 左下两团淡蓝水彩
    const c = o.c
    const k = ap(o, 0, 0.6)
    c.save()
    c.globalAlpha *= clamp(k * 1.5, 0, 1)
    c.beginPath()
    c.ellipse(B.x(470), B.y(230), B.d(112), B.d(122), -0.2, 0, TAU)
    c.fillStyle = pcol(o, 'blobCol', '色块颜色', '#F1E0C9')
    c.fill()
    c.restore()
    soft(o, B, 185, 556, 42, '#D5E3F3', 0.7)
    soft(o, B, 218, 540, 26, '#D5E3F3', 0.6)
  },
  over: (o, t, g, B) => {
    const ink = pcol(o, 'ink', '字色', '#16191F')
    mod(o, 'tag', '三步', () => {
      const s = t('tag')
      if (!s) return
      const ts = HEI(B.k(40), ink, 900, { align: 'center', maxW: B.d(200) })
      const w = Math.max(B.d(130), widest(g, [s], ts) + B.d(66))
      brushTag(g, B.x(355), B.y(452), w, B.d(66), -8, pcol(o, 'yCol', '黄笔刷颜色', '#FEE66A'), s, ts, ap(o, 0.2, 0.5), 4)
    })
    mod(o, 'title', '标题', () => {
      const ts = HEI(B.k(42), ink, 900, { align: 'left', maxW: B.d(290) })
      const k = ap(o, 0.35, 0.6)
      tilt(g, B.x(318), B.y(503), -4, () => line(g, t('t1'), 0, 0, ts, k))
      brushLine(g, B.x(318), B.y(563), -4, t('t2'), ts, rgba(pcol(o, 'bCol', '蓝笔刷颜色', '#C8DAF0'), 0.85), B.d(28), B.d(18), B.d(62), ap(o, 0.5, 0.6), 7)
    })
    mod(o, 'list', '三步清单', () => {
      const rows = pairsOf(t('items')).slice(0, ROW05.length)
      const navy = pcol(o, 'discCol', '图标底色', '#1446AC')
      const ts1 = HEI(B.k(29), ink, 700, { align: 'left', maxW: B.d(330) })
      const ts2 = HEI(B.k(24), pcol(o, 'subCol', '说明字色', '#5B6272'), 500, { align: 'left', maxW: B.d(330) })
      const [lx, lw] = span(B, 212, 535, 1.08)
      rows.forEach(([a, b], i) => {
        const y = B.y(ROW05[i])
        rise(g, ap(o, 0.6 + i * 0.12, 0.45), B.d(12), () => {
          shade(g, 'rgba(20,60,160,0.25)', B.d(10), B.d(3), () => disc(g, B.x(136), y, B.d(46), navy))
          glyph(g, ICO05[i], B.x(136), y, B.k(22), '#FFFFFF', { lw: B.k(5) })
          line(g, a, B.x(212), y - B.d(20), ts1)
          if (b) line(g, b, B.x(212), y + B.d(27), ts2)
        })
        if (i < rows.length - 1) hair(g, lx, y + B.d(65), lx + lw, y + B.d(65), pcol(o, 'ruleCol', '分隔线颜色', '#E7E2DB'), B.d(2), ap(o, 0.75 + i * 0.12, 0.5))
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 06 推荐电影：深蓝底（下方暗红光）+ 圆形人像（蓝紫细环 + 左边一小段白弧 + 外圈一段粗紫弧）+ 白色手写「推荐 / 这部电影」+ 弯箭头
// + 斜放的海报配图（蓝紫发光细边 + 手写片名）+ 三个半透明胶囊 + 蓝色引号金句 + 一道蓝色弧线（c06，624 × 1092）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p50-movie-pick',
  name: '圆形人像·推荐电影·斜放海报·金句',
  board: { W: 624, H: 1092, gy: [[0, 1], [540, 1], [1092, 1]], fx: 1.08 },
  texts: [
    ['h1', '手写第一行', '推荐'],
    ['h2', '手写第二行', '这部电影'],
    ['poster', '海报手写', '那年夏天'],
    ['items', '三个胶囊（| 分隔）', '唯美的画面|动人的音乐|治愈的故事'],
    ['q1', '金句第一行', '有些相遇'],
    ['q2', '金句第二行', '就是为了让你成为更好的自己.']
  ],
  rounds: [['roundSub', '海报圆角', 2.4]],
  cells: [bcircle(226.5, 300, 383, face()), bc(315, 417.5, 272, 415, { roundKey: 'roundSub', rotate: -6 })],
  under: (o, B, g) => {
    navyBg(o, B, [[560, 1090, 330, 0.55], [160, 1120, 260, 0.35]], '#0C1A2D', '#1C2236', '#7A3B58')
    slot(o, g, 1, true, 'video')
  },
  over: (o, t, g, B) => {
    mod(o, 'ring', '圆环', () => {
      const q = o.cells[0]
      const k = ap(o, 0, 0.9)
      if (!q || k <= 0) return
      const cx = q.x + q.w / 2
      const cy = q.y + q.h / 2
      const r = q.w / 2 + B.d(2)
      const rot = g.still ? 0 : Math.sin(o.t * 0.7) * 10
      const gr = o.c.createLinearGradient(cx - r, cy - r, cx + r, cy + r)
      gr.addColorStop(0, pcol(o, 'ringCol', '细环颜色', '#5A8DF8'))
      gr.addColorStop(1, '#8D5CF2')
      arcSeg(g, cx, cy, r, -90, 270, gr, B.d(3.5), k)
      arcSeg(g, cx, cy, r + B.d(1), 160 + rot, 202 + rot, '#FFFFFF', B.d(5), clamp(k * 1.5 - 0.3, 0, 1))
      const R = q.w / 2 + B.d(14)
      const gp = o.c.createLinearGradient(0, cy - R, 0, cy)
      gp.addColorStop(0, '#B4A3FF')
      gp.addColorStop(1, pcol(o, 'arcCol', '外弧颜色', '#7A58EE'))
      arcSeg(g, cx, cy, R, -94 + rot, -4 + rot, gp, B.d(6.5), clamp(k * 1.4 - 0.2, 0, 1))
    })
    mod(o, 'poster', '海报', () => {
      const q = o.cells[1]
      const k = ap(o, 0.3, 0.5)
      if (!q || k <= 0) return
      cellRing(o, g, 1, pcol(o, 'posterEdge', '海报边框颜色', '#5D6BFF'), B.k(3.2), k, 'rgba(93,107,255,0.75)', B.k(10))
      const s = t('poster')
      if (!s) return
      tilt(g, q.x + q.w / 2, q.y + q.h / 2, q.rotate ?? 0, () =>
        line(g, s, B.d(12), B.d(155), HAND(B.k(42), '#FFFFFF', { align: 'center', bold: 0.03, shadow: 'rgba(0,0,0,0.5)', maxW: q.w * 0.85 }), ap(o, 0.7, 0.7))
      )
    })
    mod(o, 'hand', '手写', () => {
      const col = pcol(o, 'handCol', '手写颜色', '#FFFFFF')
      const k = ap(o, 0.2, 0.8)
      const ts = HAND(B.k(36), col, { align: 'center', bold: 0.02, maxW: B.d(170) })
      tilt(g, B.x(506), B.y(198), -8, () => line(g, t('h1'), 0, 0, ts, k))
      tilt(g, B.x(519), B.y(241), -8, () => line(g, t('h2'), 0, 0, ts, clamp(k * 1.5 - 0.4, 0, 1)))
      arrowQ(g, B.x(475), B.y(303), B.x(515), B.y(312), B.x(549), B.y(278), col, B.d(2.6), ap(o, 0.8, 0.5))
    })
    mod(o, 'pills', '三个胶囊', () => {
      const ts = HEI(B.k(28), pcol(o, 'pillInk', '胶囊字色', '#F2F4FA'), 700, { align: 'center', maxW: B.d(260) })
      const fill = rgba(pcol(o, 'pillCol', '胶囊颜色', '#FFFFFF'), 0.12)
      listOf(t('items'))
        .slice(0, 3)
        .forEach((s, i) => {
          const y = B.y(602 + i * 78)
          const w = Math.max(B.d(206), widest(g, [s], ts) + B.d(60))
          const x = B.x(42)
          slideIn(g, ap(o, 0.4 + i * 0.12, 0.45), -B.d(24), () => {
            block(g, x, y - B.d(30), w, B.d(60), B.d(30), fill)
            line(g, s, x + w / 2, y + B.d(1), ts)
          })
        })
    })
    mod(o, 'quote', '金句', () => {
      const blue = pcol(o, 'quoteCol', '引号颜色', '#3E62F2')
      const ts = HEI(B.k(28.5), pcol(o, 'quoteInk', '金句字色', '#EEF0F6'), 500, { align: 'left', maxW: B.d(470) })
      const k = ap(o, 0.75, 0.6)
      if (k <= 0) return
      quoteMk(g, B.x(59.5), B.y(887), B.d(18), blue, true, k)
      line(g, t('q1'), B.x(91), B.y(905.5), ts, k)
      const s2 = t('q2')
      line(g, s2, B.x(76), B.y(954), ts, clamp(k * 1.5 - 0.4, 0, 1))
      if (s2) quoteMk(g, B.x(76) + widest(g, [s2], ts) + B.d(33), B.y(964.5), B.d(18), blue, false, ap(o, 1.1, 0.4))
      const P = (x: number, y: number): [number, number] => [B.x(x), B.y(y)]
      trail(g, [P(172, 992), P(205, 1008), P(245, 1015), P(290, 1006), P(322, 990)], blue, B.d(3), ap(o, 1.2, 0.5))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 07 旅行清单：浅蓝底（底部淡蓝波浪）+ 左上人像 + 右列三张配图 + 黄笔刷标题 + 第二行大字 + 五条蓝圆编号清单
// + 蓝色飞机（轻轻浮）+ 弯箭头 + 蓝色手写两行 + 波浪下划线（c07，628 × 1144）
// ═══════════════════════════════════════════════════════════════════

const ROW07 = [687, 751, 815, 880, 945]

talk({
  id: 'p50-trip-list',
  name: '人像三图·黄笔刷标题·五条清单·飞机',
  board: { W: 628, H: 1144, fx: 1.1 },
  texts: [
    ['tag', '笔刷标题', '海岛旅行'],
    ['title', '标题', '必做的5件事'],
    ['items', '清单（| 分隔）', '看一场日落|逛一条老街|坐一趟渡轮|找一片海滩|尝一顿海鲜'],
    ['h1', '手写第一行', '一起去看'],
    ['h2', '手写第二行', '更大的世界']
  ],
  rounds: [
    ['roundMain', '人像圆角', 2.6],
    ['roundSub', '配图圆角', 2.6]
  ],
  cells: [
    bc(33, 97, 337, 370, face({ roundKey: 'roundMain' }), 'x'),
    bc(385, 97, 203, 155, { roundKey: 'roundSub' }, 'x'),
    bc(385, 268, 203, 155, { roundKey: 'roundSub' }, 'x'),
    bc(385, 438, 203, 159, { roundKey: 'roundSub' }, 'x')
  ],
  under: (o, B, g) => {
    lightBg(o, B, [[300, 300, 360, 0.6], [520, 900, 260, 0.6]], '#EFF3F8', '#E6EFFC')
    waves(o, B, 1050, ['rgba(203,224,252,0.95)', 'rgba(190,214,250,0.5)'], 26)
    const icons: Glyph[] = ['waves', 'home', 'temple']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, t, g, B) => {
    frames(o, g, B, [1, 2, 3], 2, 'rgba(255,255,255,0.9)', 'rgba(40,70,130,0.12)')
    const ink = pcol(o, 'ink', '字色', '#1A2440')
    mod(o, 'title', '笔刷标题', () => {
      const ts = HEI(B.k(46), ink, 900, { align: 'left', maxW: B.d(300) })
      const ts2 = HEI(B.k(44), ink, 900, { align: 'left', maxW: B.d(320) })
      brushLine(g, B.x(66), B.y(532), -6, t('tag'), ts, pcol(o, 'yCol', '黄笔刷颜色', '#FEE96A'), B.d(36), B.d(28), B.d(72), ap(o, 0.15, 0.55), 3)
      tilt(g, B.x(64), B.y(595), -5, () => line(g, t('title'), 0, 0, ts2, ap(o, 0.3, 0.55)))
    })
    mod(o, 'list', '五条清单', () => {
      const blue = pcol(o, 'numCol', '编号颜色', '#1D4BC0')
      const ts = HEI(B.k(30), ink, 500, { align: 'left', maxW: B.d(260) })
      const nts = HEI(B.k(22), '#FFFFFF', 800)
      const items = listOf(t('items')).slice(0, ROW07.length)
      const rule = rgba(pcol(o, 'ruleCol', '分隔线颜色', '#96AFD7'), 0.35)
      items.forEach((s, i) => {
        const y = B.y(ROW07[i])
        rise(g, ap(o, 0.4 + i * 0.09, 0.4), B.d(10), () => {
          disc(g, B.x(66), y, B.d(20), blue, String(i + 1), nts)
          line(g, s, B.x(110), y + B.d(1), ts)
        })
        if (i < items.length - 1) hair(g, B.x(110), y + B.d(32), B.x(385), y + B.d(32), rule, B.d(1.6), ap(o, 0.5 + i * 0.09, 0.4))
      })
    })
    mod(o, 'plane', '飞机', () => {
      const blue = pcol(o, 'planeCol', '飞机颜色', '#1E4DBE')
      const k = ap(o, 0.7, 0.5)
      if (k <= 0) return
      const x = B.x(508)
      const y = B.y(746.5) + bob(o, 2.4, 0, B.d(4))
      pop(g, k, x, y, () => planeIco(g, x, y, B.d(31), -42, blue))
      hair(g, B.x(468), B.y(782), B.x(487), B.y(763), rgba(blue, 0.6), B.d(2.2), k)
      arrowQ(g, B.x(390), B.y(688), B.x(430), B.y(702), B.x(466), B.y(655), pcol(o, 'arrowCol', '箭头颜色', '#3F6FE6'), B.d(3), ap(o, 0.55, 0.5))
    })
    mod(o, 'hand', '手写', () => {
      const col = pcol(o, 'handCol', '手写颜色', '#2A3F9E')
      const k = ap(o, 0.85, 0.8)
      const ts = HAND(B.k(34), col, { align: 'center', bold: 0.02, maxW: B.d(220) })
      tilt(g, B.x(463), B.y(921), -8, () => line(g, t('h1'), 0, 0, ts, k))
      tilt(g, B.x(489), B.y(964), -8, () => line(g, t('h2'), 0, 0, ts, clamp(k * 1.5 - 0.4, 0, 1)))
      const pts: Array<[number, number]> = []
      for (let j = 0; j <= 16; j += 1) pts.push([B.x(432 + (106 * j) / 16), B.y(1012 - j * 0.5 + Math.sin((j / 16) * TAU * 1.5) * 5)])
      trail(g, pts, col, B.d(3.4), ap(o, 1.3, 0.5))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 08 职场干货：近黑底 + 上方人像（浅灰细框）+ 右边白色手写「职场 / 干货」+ 黄色两笔 + 渐变细框引号（白 / 黄两行大字）
// + 三格半透明图标（灯泡 / 两人 / 柱状）+ 底部「—— 让成长看得见 ——」（c08，624 × 1144）
// ═══════════════════════════════════════════════════════════════════

const X08 = [129, 313.5, 496.5]

talk({
  id: 'p50-work-tips',
  name: '职场干货·引号框·三格图标',
  board: { W: 624, H: 1144, fx: 1.1 },
  texts: [
    ['h1', '手写第一行', '职场'],
    ['h2', '手写第二行', '干货'],
    ['q1', '引号第一行', '如何在工作中'],
    ['q2', '引号第二行（黄字）', '快速提升自己？'],
    ['items', '三格（| 分隔）', '主动学习|建立人脉|积累经验'],
    ['foot', '底部一行', '让成长看得见']
  ],
  rounds: [['roundMain', '人像圆角', 2.8]],
  cells: [bc(45, 103, 402, 429, face({ roundKey: 'roundMain' }), 'x')],
  under: (o, B) => navyBg(o, B, [[300, 520, 420, 0.08]], '#0E1116', '#11151D', '#3A4660'),
  over: (o, t, g, B) => {
    cellRing(o, g, 0, 'rgba(226,228,234,0.85)', B.k(2.6), ap(o, 0, 0.5), 'rgba(0,0,0,0.4)', B.k(8))
    const yc = pcol(o, 'yCol', '黄色', '#F8E651')
    mod(o, 'hand', '手写', () => {
      const col = pcol(o, 'handCol', '手写颜色', '#FFFFFF')
      const k = ap(o, 0.2, 0.7)
      const ts = HAND(B.k(44), col, { align: 'center', bold: 0.03, maxW: B.d(130) })
      tilt(g, B.x(527), B.y(260.5), -3, () => line(g, t('h1'), 0, 0, ts, k))
      tilt(g, B.x(529), B.y(317), -3, () => line(g, t('h2'), 0, 0, ts, clamp(k * 1.5 - 0.4, 0, 1)))
      twoLines(g, B, [485, 366, 578, 355], [500, 378, 556, 371], pcol(o, 'lineCol', '下划线颜色', '#F5DC2C'), 5.5, 4.5, ap(o, 0.6, 0.5))
    })
    mod(o, 'quote', '引号框', () => {
      const k = ap(o, 0.3, 0.6)
      if (k <= 0) return
      const [x0, w] = span(B, 45, 578, 1.08)
      const y0 = B.y(553)
      const h = B.y(760) - y0
      const c = o.c
      // 渐变细框：左下暗、右上亮
      const gr = c.createLinearGradient(x0, y0 + h, x0 + w, y0)
      gr.addColorStop(0, 'rgba(255,255,255,0.16)')
      gr.addColorStop(0.6, 'rgba(255,255,255,0.3)')
      gr.addColorStop(1, 'rgba(255,255,255,0.62)')
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      c.beginPath()
      rrSub(c, x0, y0, w, h, B.d(18))
      c.strokeStyle = gr
      c.lineWidth = Math.max(1, B.d(2.4))
      c.stroke()
      c.restore()
      quoteMk(g, x0 + B.d(36.5), B.y(593), B.d(21), yc, true, k)
      const ts1 = HEI(B.k(50), pcol(o, 'ink', '字色', '#FFFFFF'), 800, { align: 'left', maxW: w - B.d(100) })
      const ts2 = HEI(B.k(50), yc, 800, { align: 'left', maxW: w - B.d(100) })
      line(g, t('q1'), x0 + B.d(67), B.y(627), ts1, k)
      line(g, t('q2'), x0 + B.d(67), B.y(694.5), ts2, clamp(k * 1.5 - 0.4, 0, 1))
      quoteMk(g, x0 + w - B.d(37), B.y(737), B.d(13), yc, false, ap(o, 0.9, 0.4))
    })
    mod(o, 'tiles', '三格图标', () => {
      const ts = HEI(B.k(25), pcol(o, 'tileInk', '格子字色', '#F4F5F7'), 700, { align: 'center', maxW: B.d(150) })
      const fill = rgba(pcol(o, 'tileCol', '格子颜色', '#FFFFFF'), 0.09)
      const cols = [pcol(o, 'ico1', '图标一颜色', '#F7D34B'), pcol(o, 'ico2', '图标二颜色', '#F3EEDC'), pcol(o, 'ico3', '图标三颜色', '#F1DD86')]
      listOf(t('items'))
        .slice(0, X08.length)
        .forEach((s, i) => {
          const cx = B.x(X08[i])
          const y0 = B.y(778)
          rise(g, ap(o, 0.5 + i * 0.12, 0.45), B.d(12), () => {
            block(g, cx - B.d(81), y0, B.d(162), B.d(142), B.d(16), fill)
            const iy = y0 + B.d(52)
            const r = B.d(26)
            if (i === 0) bulbIco(g, cx, iy, r, cols[0])
            else if (i === 1) duoIco(g, cx, iy, r, cols[1], '#252A33')
            else barsIco(g, cx, iy, r, cols[2])
            line(g, s, cx, y0 + B.d(106.5), ts)
          })
        })
    })
    mod(o, 'foot', '底部一行', () => {
      const s = t('foot')
      const k = ap(o, 0.85, 0.5)
      if (!s || k <= 0) return
      const ts = HEI(B.k(28), pcol(o, 'footInk', '底部字色', '#E6E8EC'), 500, { align: 'center', maxW: B.d(300) })
      const cx = B.x(312)
      const y = B.y(1010)
      line(g, s, cx, y, ts, k)
      const hw = widest(g, [s], ts) / 2 + B.d(16)
      const [x0, w] = span(B, 48, 578, 1.08)
      const c = o.c
      const gl = c.createLinearGradient(x0, 0, cx - hw, 0)
      gl.addColorStop(0, 'rgba(255,255,255,0.12)')
      gl.addColorStop(1, 'rgba(255,255,255,0.75)')
      hair(g, cx - hw, y, x0, y, gl, B.d(2.5), k)
      const grr = c.createLinearGradient(cx + hw, 0, x0 + w, 0)
      grr.addColorStop(0, 'rgba(255,255,255,0.75)')
      grr.addColorStop(1, 'rgba(255,255,255,0.12)')
      hair(g, cx + hw, y, x0 + w, y, grr, B.d(2.5), k)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 09 生活很简单：浅蓝底（大片白色柔光）+ 上方大人像 + 斜放的黄绿标签 + 下接白卡两行大字 + 右边淡蓝圆点（轻轻浮）
// + 左下配图 + 深蓝手写「愿你 / 心中有光」+ 描边心 + 弯箭头（c09，624 × 1144）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p50-simple-life',
  name: '大人像·黄标签·白卡金句·配图手写',
  board: { W: 624, H: 1144, fx: 1.1 },
  texts: [
    ['tag', '黄标签', '生活很简单'],
    ['l1', '金句第一行', '把喜欢的事情'],
    ['l2', '金句第二行', '做到极致就好'],
    ['h1', '手写第一行', '愿你'],
    ['h2', '手写第二行', '心中有光']
  ],
  rounds: [
    ['roundMain', '人像圆角', 2.8],
    ['roundSub', '配图圆角', 2.6]
  ],
  cells: [bc(100, 105, 450, 430, face({ roundKey: 'roundMain' }), 'x'), bc(47, 757, 348, 268, { roundKey: 'roundSub' }, 'x')],
  under: (o, B, g) => {
    lightBg(o, B, [[600, 420, 330, 0.95], [450, 1080, 420, 0.95], [80, 1100, 260, 0.8]], '#C4DBF8', '#E9F1FD')
    const [x0, w] = span(B, 100, 550, 1.08)
    card(g, x0, B.y(540), w, B.y(722) - B.y(540), B.k(18), { fill: 'rgba(255,255,255,0.78)', edge: 'rgba(255,255,255,0.9)', edgeW: 0.15, shadow: 'rgba(40,80,150,0.12)', blur: 2.4, oy: 0.6 }, ap(o, 0.1, 0.5))
    slot(o, g, 1, false, 'sun')
  },
  over: (o, t, g, B) => {
    frames(o, g, B, [1], 2, 'rgba(255,255,255,0.9)', 'rgba(40,70,130,0.14)')
    const ink = pcol(o, 'ink', '字色', '#18202E')
    mod(o, 'tag', '黄标签', () => {
      const s = t('tag')
      if (!s) return
      const ts = HEI(B.k(41), ink, 900, { align: 'center', maxW: B.d(320) })
      const w = Math.max(B.d(200), widest(g, [s], ts) + B.d(86))
      const h = B.d(78)
      const cx = B.x(207)
      const cy = B.y(559)
      pop(g, ap(o, 0.2, 0.5), cx, cy, () =>
        tilt(g, cx, cy, -4, () => {
          shade(g, 'rgba(120,140,40,0.18)', B.d(10), B.d(3), () => block(g, -w / 2, -h / 2, w, h, B.d(14), pcol(o, 'tagCol', '标签颜色', '#E8F27E')))
          line(g, s, 0, B.d(1), ts)
        })
      )
    })
    mod(o, 'quote', '白卡金句', () => {
      const ts = HEI(B.k(40), ink, 900, { align: 'left', maxW: B.d(380) })
      const k = ap(o, 0.35, 0.6)
      tilt(g, B.x(163), B.y(616), -3, () => line(g, t('l1'), 0, 0, ts, k))
      tilt(g, B.x(163), B.y(673), -3, () => line(g, t('l2'), 0, 0, ts, clamp(k * 1.5 - 0.4, 0, 1)))
    })
    mod(o, 'dot', '蓝色圆点', () => {
      const k = ap(o, 0.5, 0.5)
      if (k <= 0) return
      const x = B.x(530)
      const y = B.y(780) + bob(o, 3, 0, B.d(5))
      pop(g, k, x, y, () => disc(g, x, y, B.d(35), rgba(pcol(o, 'dotCol', '圆点颜色', '#B2D0F8'), 0.85)))
    })
    mod(o, 'hand', '手写', () => {
      const col = pcol(o, 'handCol', '手写颜色', '#283452')
      const k = ap(o, 0.7, 0.8)
      const ts = HAND(B.k(35), col, { align: 'center', bold: 0.02, maxW: B.d(170) })
      tilt(g, B.x(478), B.y(916.5), -8, () => line(g, t('h1'), 0, 0, ts, k))
      tilt(g, B.x(497), B.y(955.5), -8, () => line(g, t('h2'), 0, 0, ts, clamp(k * 1.5 - 0.4, 0, 1)))
      heartO(g, B.x(559), B.y(913), B.d(10), col, B.d(2.4), 8, ap(o, 1.1, 0.4))
      arrowQ(g, B.x(455), B.y(1006), B.x(490), B.y(1018), B.x(525), B.y(986), col, B.d(2.4), ap(o, 1.2, 0.5))
    })
  }
})
