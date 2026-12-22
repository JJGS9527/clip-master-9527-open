/**
 * 排版 · 口播出镜 P39（「排版参考1/口播/短视频字幕排版模板合集.png」：16 款整屏口播字幕排版）。
 * 图集每格是一张 3:4 左右的口播截图，字幕都在下半截；格子外面的图集标题、编号不画。
 *
 * 版面：每格放大 2 倍（_tmp_pb/p39/cNN.png，kb/boxes.json 量的框），量法见 talkKit.ts。
 * 这 16 张都比 9:16 胖：9:16 下版面宽撑满、多出来的高上下各插一半（字幕落在画面 56%–86% 高）；
 * 横屏 / 方屏版面高撑满居中，15 的竖排胶囊按 gx 贴在右边。
 * 全部是整屏口播（host）+ 字幕层：黑半透明逐行底、黄笔刷 / 毛边纸块、黑描边斜排大字、对话气泡、闪光短线、弯箭头。
 * 参考 10 号「01」后面那两个字是乱码，改成「第一步」。
 */
import { TAU, clamp, rgba, rrSub } from '../stickerPack/kit'
import { type TS, brushBlock, eo, hash, line, richSegs, swash, textW } from './els'
import { HEI, type BM, type G, type O, type Pt, ap, burst, fillIco, glyph, host, listOf, mod, pcol, pnum, pop, rise, slideIn, talk } from './talkKit'

/** 黄（笔刷 / 标签 / 强调字）、近黑字、红（标签 / 下划线）、青（10 号第二行） */
const YEL = '#FFD21F'
const INK = '#141414'
const RED = '#F0384E'
const CYAN = '#2EC7F0'

/** 斜着画（以 x, y 为中心转 deg 度；里面按 0, 0 画） */
function tilt(g: G, x: number, y: number, deg: number, fn: () => void): void {
  const c = g.c
  c.save()
  c.translate(x, y)
  c.rotate((deg * Math.PI) / 180)
  fn()
  c.restore()
}

/** 字条底：圆角块 + 可选细边 */
type BoxLook = { fill: string; edge: string; ew: number; r: number }

function bar(g: G, x: number, y: number, w: number, h: number, lk: BoxLook): void {
  const c = g.c
  c.save()
  c.beginPath()
  rrSub(c, x, y, w, h, lk.r)
  c.fillStyle = lk.fill
  c.fill()
  if (lk.edge && lk.ew > 0) {
    c.strokeStyle = lk.edge
    c.lineWidth = lk.ew
    c.stroke()
  }
  c.restore()
}

/** 黑半透明字条（颜色 / 不透明度可调；edgeA = 浅色细边的不透明度，0 不画） */
function boxLook(o: O, B: BM, a: number, r: number, edgeA = 0.22): BoxLook {
  const col = pcol(o, 'boxCol', '底条颜色', '#000000')
  const al = pnum(o, 'boxA', '底条不透明度', a, 0, 1, 0.01)
  return { fill: rgba(col, al), edge: edgeA > 0 ? `rgba(255,255,255,${edgeA})` : '', ew: Math.max(1, B.d(1.5)), r: B.d(r) }
}

/** 一行字 + 按字宽的底条：align left 时 x 是条左边，center 时 x 是条中线；返回条宽 */
function boxLine(g: G, s: string, x: number, cy: number, ts: TS, h: number, padX: number, lk: BoxLook, align: 'left' | 'center'): number {
  if (!s) return 0
  const tw = Math.min(textW(g, s, ts), ts.maxW ?? Number.POSITIVE_INFINITY)
  const w = tw + padX * 2
  const x0 = align === 'left' ? x : x - w / 2
  bar(g, x0, cy - h / 2, w, h, lk)
  line(g, s, align === 'left' ? x0 + padX : x, cy, { ...ts, align })
  return w
}

/** 三次贝塞尔取点（像素） */
function bez(a: Pt, b: Pt, c: Pt, d: Pt, n = 24): Pt[] {
  const out: Pt[] = []
  for (let i = 0; i <= n; i += 1) {
    const t = i / n
    const u = 1 - t
    const A = u * u * u
    const Bq = 3 * u * u * t
    const C = 3 * u * t * t
    const D = t * t * t
    out.push([A * a[0] + Bq * b[0] + C * c[0] + D * d[0], A * a[1] + Bq * b[1] + C * c[1] + D * d[1]])
  }
  return out
}

/** 几段贝塞尔接成一条折线（后一段去掉重复的起点） */
function chain(...parts: Pt[][]): Pt[] {
  return parts.reduce<Pt[]>((acc, p, i) => acc.concat(i ? p.slice(1) : p), [])
}

/** 折线按长度取前 k 那一截 */
function polyCut(pts: Pt[], k: number): Pt[] {
  if (k >= 1) return pts
  const L: number[] = [0]
  for (let i = 1; i < pts.length; i += 1) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  const goal = L[L.length - 1] * Math.max(0, k)
  const out: Pt[] = [pts[0]]
  for (let i = 1; i < pts.length; i += 1) {
    if (L[i] <= goal) {
      out.push(pts[i])
      continue
    }
    const f = (goal - L[i - 1]) / Math.max(1e-6, L[i] - L[i - 1])
    out.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f])
    break
  }
  return out
}

/** 折线按 k 画出来（圆头圆角），head > 0 时末端带一个箭头（翼长 head 像素） */
function arrowK(g: G, pts: Pt[], k: number, col: string, lw: number, head: number, shadow = 'rgba(0,0,0,0.3)'): void {
  if (k <= 0 || pts.length < 2) return
  const c = g.c
  const seg = polyCut(pts, k)
  if (seg.length < 2) return
  c.save()
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.strokeStyle = col
  c.lineWidth = lw
  if (shadow) {
    c.shadowColor = shadow
    c.shadowBlur = lw * 1.6
    c.shadowOffsetY = lw * 0.3
  }
  c.beginPath()
  seg.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
  if (head > 0) {
    const [ex, ey] = seg[seg.length - 1]
    const [px, py] = seg[Math.max(0, seg.length - 3)]
    const a = Math.atan2(ey - py, ex - px)
    c.moveTo(ex + Math.cos(a + 2.5) * head, ey + Math.sin(a + 2.5) * head)
    c.lineTo(ex, ey)
    c.lineTo(ex + Math.cos(a - 2.5) * head, ey + Math.sin(a - 2.5) * head)
  }
  c.stroke()
  c.restore()
}

/** 毛边纸块（四边都撕得毛毛的，带落影）：x, y 左上（像素） */
function paper(g: G, x: number, y: number, w: number, h: number, col: string, seed: number): void {
  const c = g.c
  const j = Math.min(w, h) * 0.035
  const pts: Pt[] = []
  const nx = 18
  const ny = 6
  for (let i = 0; i <= nx; i += 1) pts.push([x + (w * i) / nx, y + (hash(i, seed) - 0.5) * j * 2])
  for (let i = 1; i <= ny; i += 1) pts.push([x + w + (hash(i + 30, seed) - 0.5) * j * 2.6, y + (h * i) / ny])
  for (let i = nx - 1; i >= 0; i -= 1) pts.push([x + (w * i) / nx, y + h + (hash(i + 60, seed) - 0.5) * j * 2])
  for (let i = ny - 1; i >= 1; i -= 1) pts.push([x + (hash(i + 90, seed) - 0.5) * j * 2.6, y + (h * i) / ny])
  c.save()
  c.shadowColor = 'rgba(0,0,0,0.35)'
  c.shadowBlur = j * 3
  c.shadowOffsetY = j
  c.beginPath()
  pts.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)))
  c.closePath()
  c.fillStyle = col
  c.fill()
  c.restore()
}

/** 小太阳：实心圆 + 8 道光芒（r 像素） */
function sun(g: G, x: number, y: number, r: number, col: string): void {
  const c = g.c
  c.save()
  c.beginPath()
  c.arc(x, y, r * 0.62, 0, TAU)
  c.fillStyle = col
  c.fill()
  c.lineCap = 'round'
  c.strokeStyle = col
  c.lineWidth = r * 0.22
  for (let i = 0; i < 8; i += 1) {
    const a = (i * TAU) / 8 - Math.PI / 2
    c.beginPath()
    c.moveTo(x + Math.cos(a) * r * 0.95, y + Math.sin(a) * r * 0.95)
    c.lineTo(x + Math.cos(a) * r * 1.4, y + Math.sin(a) * r * 1.4)
    c.stroke()
  }
  c.restore()
}

/** 压在画面上的大白字：黑描边 + 落影（accent = `*段*` 的颜色） */
function bigTs(B: BM, n: number, col: string, mw: number, accent: string, align: 'left' | 'center' = 'center'): TS {
  return HEI(B.k(n), col, 900, { align, maxW: B.d(mw), accent, stroke: '#111111', strokeW: B.k(n) * 0.16, shadow: 'rgba(0,0,0,0.45)' })
}

// ═══════════════════════════════════════════════════════════════════
// 01 两行各自黑底的居中字幕 + 第一行右上一道黄色角线（c01，442 × 588）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p39-two-boxes',
  name: '双行黑底字幕·右上黄色角线',
  board: { W: 442, H: 588 },
  texts: [
    ['l1', '第一行', '今天和大家分享一个'],
    ['l2', '第二行', '非常实用的小技巧']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    mod(o, 'text', '两行字幕', () => {
      const lk = boxLook(o, B, 0.62, 10)
      const ts = HEI(B.k(37), pcol(o, 'ink', '字色', '#FFFFFF'), 800, { align: 'center', maxW: B.d(380) })
      const rows: Array<[string, number, number]> = [
        [t('l1'), 465, 0.1],
        [t('l2'), 522, 0.25]
      ]
      rows.forEach(([s, y, at]) => rise(g, ap(o, at, 0.5), B.d(16), () => boxLine(g, s, B.x(227), B.y(y), ts, B.d(56), B.d(20), lk, 'center')))
    })
    mod(o, 'corner', '黄色角线', () => {
      // 一道横线，右头圆角往下拐
      const r = 14
      const pts: Pt[] = [B.p(228, 415), B.p(332 - r, 415)]
      for (let i = 1; i <= 8; i += 1) {
        const a = -Math.PI / 2 + (i / 8) * (Math.PI / 2)
        pts.push(B.p(332 - r + Math.cos(a) * r, 415 + r + Math.sin(a) * r))
      }
      pts.push(B.p(332, 434))
      arrowK(g, pts, ap(o, 0.45, 0.5), pcol(o, 'yCol', '角线颜色', YEL), B.d(3.5), 0, '')
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 02 斜排三行：白字 / 黄笔刷压黑色大字 / 白字 + 右上黄闪光（c02，434 × 588）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p39-tilt-brush',
  name: '斜排三行·黄笔刷压黑色大字',
  board: { W: 434, H: 588 },
  texts: [
    ['l1', '第一行', '今天分享一个'],
    ['hi', '笔刷大字', '非常实用'],
    ['l3', '第三行', '的小技巧']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const yc = pcol(o, 'yCol', '黄色', YEL)
    const ink = pcol(o, 'ink', '字色', '#FFFFFF')
    const wt = (n: number, mw: number): TS => HEI(B.k(n), ink, 900, { align: 'center', maxW: B.d(mw), shadow: 'rgba(0,0,0,0.55)', stroke: 'rgba(20,20,24,0.45)', strokeW: B.k(n) * 0.08 })
    mod(o, 'l1', '第一行', () => rise(g, ap(o, 0.1, 0.5), B.d(18), () => tilt(g, B.x(150), B.y(392), -8, () => line(g, t('l1'), 0, 0, wt(41, 300)))))
    mod(o, 'hi', '黄笔刷大字', () => {
      const k = ap(o, 0.3, 0.6)
      const s = t('hi')
      const ts = HEI(B.k(62), INK, 900, { align: 'center', maxW: B.d(300) })
      const bw = Math.max(B.d(180), Math.min(B.d(300), textW(g, s, ts)) + B.d(45))
      tilt(g, B.x(215), B.y(470), -5, () => {
        brushBlock(g, -bw / 2, -B.d(44), bw, B.d(88), yc, eo(k), 3)
        line(g, s, 0, B.d(2), ts, k)
      })
    })
    mod(o, 'l3', '第三行', () => rise(g, ap(o, 0.5, 0.5), B.d(18), () => tilt(g, B.x(316), B.y(528), -5, () => line(g, t('l3'), 0, 0, wt(42, 200)))))
    mod(o, 'spark', '闪光', () => {
      const k = ap(o, 0.7, 0.5)
      burst(
        g,
        B.x(333),
        B.y(428),
        [
          [-78, B.d(22), B.d(52)],
          [-46, B.d(24), B.d(54)],
          [-14, B.d(24), B.d(50)]
        ],
        yc,
        B.d(7),
        k
      )
      burst(g, B.x(52), B.y(428), [[-140, B.d(4), B.d(26)]], '#FFFFFF', B.d(5), k)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 03 三行各自黑底、左对齐，末行黄字（c03，432 × 588）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p39-three-boxes',
  name: '三行黑底左齐字幕·末行黄字',
  board: { W: 432, H: 588 },
  texts: [
    ['l1', '第一行', '很多人都在问'],
    ['l2', '第二行', '到底该怎么做'],
    ['l3', '第三行（黄字）', '今天我就来告诉你']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    mod(o, 'text', '三行字幕', () => {
      const lk = boxLook(o, B, 0.62, 8, 0.2)
      const ink = pcol(o, 'ink', '字色', '#FFFFFF')
      const hi = pcol(o, 'hiCol', '末行字色', YEL)
      const rows: Array<[string, number, string]> = [
        [t('l1'), 374, ink],
        [t('l2'), 451, ink],
        [t('l3'), 527, hi]
      ]
      rows.forEach(([s, y, col], i) =>
        slideIn(g, ap(o, 0.1 + i * 0.18, 0.5), -B.d(30), () => boxLine(g, s, B.x(40), B.y(y), HEI(B.k(38), col, 800, { align: 'left', maxW: B.d(334) }), B.d(53), B.d(17), lk, 'left'))
      )
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 04 斜放的黄色毛边纸块 + 两行黑色大字 + 右上白闪光（c04，436 × 588）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p39-yellow-paper',
  name: '黄色毛边纸块·两行黑色大字',
  board: { W: 436, H: 588 },
  texts: [
    ['l1', '第一行', '记住这三点'],
    ['l2', '第二行', '让你少走弯路！']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    mod(o, 'paper', '黄纸块 + 字', () => {
      const k = ap(o, 0.1, 0.6)
      // 参考外框 x5–425 y365–585（转 -6° 前 ≈ 404 × 178）
      const [x, y] = B.p(217, 474)
      pop(g, k, x, y, () =>
        tilt(g, x, y, -6, () => {
          paper(g, -B.d(202), -B.d(89), B.d(404), B.d(178), pcol(o, 'yCol', '纸块颜色', YEL), 4)
          const ts = HEI(B.k(46), pcol(o, 'ink', '字色', INK), 900, { align: 'center', maxW: B.d(360) })
          line(g, t('l1'), 0, -B.d(34), ts)
          line(g, t('l2'), 0, B.d(33), ts)
        })
      )
    })
    mod(o, 'spark', '白闪光', () =>
      burst(
        g,
        B.x(374),
        B.y(398),
        [
          [-84, B.d(14), B.d(42)],
          [-54, B.d(16), B.d(46)],
          [-24, B.d(16), B.d(42)]
        ],
        '#FFFFFF',
        B.d(6),
        ap(o, 0.5, 0.5)
      )
    )
  }
})

// ═══════════════════════════════════════════════════════════════════
// 05 左上红色「重点!」斜标签 + 白色弯箭头指向人脸 + 底部白色斜字条（红细边）（c05，442 × 590）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p39-red-tag',
  name: '左上红色重点标签·弯箭头·白色斜字条',
  board: { W: 442, H: 590 },
  texts: [
    ['tag', '标签', '重点!'],
    ['body', '字条', '这个方法真的很实用']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const c = o.c
    const red = pcol(o, 'red', '红色', RED)
    mod(o, 'tag', '红标签', () => {
      const [x, y] = B.p(102, 82)
      pop(g, ap(o, 0.1, 0.5), x, y, () =>
        tilt(g, x, y, -10, () => {
          const ts = HEI(B.k(46), '#FFFFFF', 900, { align: 'center', maxW: B.d(170) })
          const w = Math.max(B.d(110), Math.min(B.d(170), textW(g, t('tag'), ts)) + B.d(40))
          const h = B.d(74)
          c.save()
          c.shadowColor = 'rgba(0,0,0,0.35)'
          c.shadowBlur = B.d(10)
          c.shadowOffsetY = B.d(3)
          c.beginPath()
          rrSub(c, -w / 2, -h / 2, w, h, B.d(16))
          c.fillStyle = red
          c.fill()
          c.restore()
          c.beginPath()
          rrSub(c, -w / 2, -h / 2, w, h, B.d(16))
          c.strokeStyle = 'rgba(255,255,255,0.92)'
          c.lineWidth = B.d(3)
          c.stroke()
          line(g, t('tag'), 0, B.d(1), ts)
        })
      )
    })
    mod(o, 'arrow', '白色弯箭头', () => arrowK(g, bez(B.p(80, 136), B.p(70, 178), B.p(88, 200), B.p(122, 204)), ap(o, 0.4, 0.5), pcol(o, 'arrowCol', '箭头颜色', '#FFFFFF'), B.d(5), B.d(13)))
    mod(o, 'body', '白色字条', () => {
      const [x, y] = B.p(222, 478)
      rise(g, ap(o, 0.3, 0.55), B.d(20), () =>
        tilt(g, x, y, -4, () => {
          const ts = HEI(B.k(39), pcol(o, 'ink', '字色', INK), 900, { align: 'center', maxW: B.d(360) })
          const w = Math.min(B.d(415), Math.max(B.d(220), textW(g, t('body'), ts) + B.d(40)))
          const h = B.d(70)
          c.save()
          c.shadowColor = 'rgba(0,0,0,0.3)'
          c.shadowBlur = B.d(12)
          c.shadowOffsetY = B.d(4)
          c.beginPath()
          rrSub(c, -w / 2, -h / 2, w, h, B.d(12))
          c.fillStyle = pcol(o, 'boxCol', '字条底色', '#FFFFFF')
          c.fill()
          c.restore()
          c.beginPath()
          rrSub(c, -w / 2, -h / 2, w, h, B.d(12))
          c.strokeStyle = red
          c.lineWidth = B.d(3)
          c.stroke()
          line(g, t('body'), 0, B.d(1), ts)
        })
      )
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 06 黑胶囊（细白边）+ 左边黄圆黑线灯泡 + 两行白字（「关注我」黄）（c06，434 × 590）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p39-bulb-pill',
  name: '黑胶囊字幕·黄圆灯泡·关注我',
  board: { W: 434, H: 590 },
  texts: [
    ['l1', '第一行', '更多实用技巧'],
    ['l2', '第二行（*黄字*）', '记得*关注我*']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const c = o.c
    const yc = pcol(o, 'yCol', '黄色', YEL)
    mod(o, 'pill', '黑胶囊', () => {
      const x0 = B.x(39)
      const y0 = B.y(415)
      const w = B.d(361)
      const h = B.d(130)
      const fill = rgba(pcol(o, 'boxCol', '胶囊颜色', '#0B0B0D'), pnum(o, 'boxA', '胶囊不透明度', 0.88, 0, 1, 0.01))
      pop(g, ap(o, 0.1, 0.5), x0 + w / 2, y0 + h / 2, () => bar(g, x0, y0, w, h, { fill, edge: 'rgba(255,255,255,0.55)', ew: B.d(2.5), r: h / 2 }))
    })
    mod(o, 'bulb', '黄圆灯泡', () => {
      const [x, y] = B.p(97, 480)
      pop(g, ap(o, 0.3, 0.5), x, y, () => {
        c.beginPath()
        c.arc(x, y, B.d(38), 0, TAU)
        c.fillStyle = yc
        c.fill()
        glyph(g, 'bulb', x, y, B.k(24), INK, { lw: B.k(3.4) })
      })
    })
    mod(o, 'text', '两行字', () => {
      const ts = HEI(B.k(36), pcol(o, 'ink', '字色', '#FFFFFF'), 800, { align: 'left', maxW: B.d(232), accent: yc })
      rise(g, ap(o, 0.35, 0.5), B.d(12), () => line(g, t('l1'), B.x(147), B.y(455), ts))
      rise(g, ap(o, 0.5, 0.5), B.d(12), () => line(g, t('l2'), B.x(147), B.y(506), ts))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 07 黑描边斜排大字 + 更大的黄色「3个方法」+ 红笔刷下划线 + 右侧黄闪光（c07，432 × 590）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p39-red-underline',
  name: '黑描边斜排大字·黄色数字·红笔刷下划线',
  board: { W: 432, H: 590 },
  texts: [
    ['l1', '第一行', '提升效率的'],
    ['l2', '第二行（黄字）', '3个方法']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const yc = pcol(o, 'yCol', '黄色', YEL)
    mod(o, 'swash', '红笔刷下划线', () => swash(g, B.x(47), B.y(566), B.x(357), B.y(514), pcol(o, 'red', '下划线颜色', RED), ap(o, 0.45, 0.55), B.k(18), 0.15))
    mod(o, 'l1', '第一行', () => rise(g, ap(o, 0.1, 0.5), B.d(18), () => tilt(g, B.x(202), B.y(390), -6, () => line(g, t('l1'), 0, 0, bigTs(B, 62, pcol(o, 'ink', '字色', '#FFFFFF'), 340, yc)))))
    mod(o, 'l2', '第二行', () => {
      const [x, y] = B.p(212, 470)
      pop(g, ap(o, 0.28, 0.5), x, y, () => tilt(g, x, y, -6, () => line(g, t('l2'), 0, 0, bigTs(B, 80, yc, 330, yc))))
    })
    mod(o, 'spark', '黄闪光', () =>
      burst(
        g,
        B.x(348),
        B.y(496),
        [
          [-36, B.d(16), B.d(42)],
          [-4, B.d(18), B.d(46)],
          [30, B.d(16), B.d(42)]
        ],
        yc,
        B.d(6),
        ap(o, 0.65, 0.5)
      )
    )
  }
})

// ═══════════════════════════════════════════════════════════════════
// 08 白色对话气泡（黑粗描边、右下尾巴、整体微斜）+ 两行错开的黑字 + 白 / 黄闪光（c08，436 × 590）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p39-speech-bubble',
  name: '白色对话气泡·黑粗描边·闪光',
  board: { W: 436, H: 590 },
  texts: [
    ['l1', '第一行', '其实很简单'],
    ['l2', '第二行', '你也可以试试']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const c = o.c
    mod(o, 'bubble', '对话气泡', () => {
      const [x, y] = B.p(219, 462)
      pop(g, ap(o, 0.1, 0.55), x, y, () =>
        tilt(g, x, y, -5, () => {
          const w = B.d(316)
          const h = B.d(124)
          const body = (): void => rrSub(c, -w / 2, -h / 2, w, h, B.d(52))
          const tail = (): void => {
            c.moveTo(w / 2 - B.d(30), h / 2 - B.d(16))
            c.lineTo(w / 2 - B.d(14), h / 2 + B.d(34))
            c.lineTo(w / 2 - B.d(82), h / 2 - B.d(4))
            c.closePath()
          }
          // 先描粗黑边再填白：填色盖住描边里半圈，只剩气泡 + 尾巴合起来的外轮廓（两块分开填，不受绕向影响）
          c.save()
          c.shadowColor = 'rgba(0,0,0,0.35)'
          c.shadowBlur = B.d(12)
          c.shadowOffsetY = B.d(4)
          c.lineJoin = 'round'
          c.beginPath()
          body()
          tail()
          c.strokeStyle = pcol(o, 'edgeCol', '描边颜色', INK)
          c.lineWidth = B.d(10)
          c.stroke()
          c.restore()
          c.fillStyle = pcol(o, 'boxCol', '气泡颜色', '#FFFFFF')
          c.beginPath()
          body()
          c.fill()
          c.beginPath()
          tail()
          c.fill()
          const ts = HEI(B.k(38), pcol(o, 'ink', '字色', INK), 900, { align: 'center', maxW: B.d(260) })
          line(g, t('l1'), -B.d(22), -B.d(24), ts)
          line(g, t('l2'), B.d(8), B.d(26), ts)
        })
      )
    })
    mod(o, 'spark', '闪光', () => {
      const k = ap(o, 0.5, 0.5)
      burst(
        g,
        B.x(80),
        B.y(428),
        [
          [-165, B.d(14), B.d(44)],
          [-135, B.d(16), B.d(48)],
          [-103, B.d(14), B.d(42)]
        ],
        '#FFFFFF',
        B.d(6),
        k
      )
      burst(
        g,
        B.x(352),
        B.y(405),
        [
          [-82, B.d(14), B.d(44)],
          [-52, B.d(16), B.d(48)],
          [-22, B.d(14), B.d(42)]
        ],
        '#FFFFFF',
        B.d(6),
        k
      )
      burst(g, B.x(62), B.y(520), [[162, B.d(4), B.d(28)]], pcol(o, 'yCol', '黄色', YEL), B.d(5), k)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 09 黄色标签「今天的内容：」+ 三行黑底条（黄圆编号 + 白字）（c09，442 × 566）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p39-num-list',
  name: '黄色标签·三行编号黑底清单',
  board: { W: 442, H: 566 },
  texts: [
    ['tag', '标签', '今天的内容：'],
    ['items', '清单（| 分隔）', '准备工作|具体步骤|注意事项']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const c = o.c
    const yc = pcol(o, 'yCol', '黄色', YEL)
    mod(o, 'tag', '黄标签', () => {
      const ts = HEI(B.k(33), INK, 900, { align: 'left', maxW: B.d(330) })
      const w = Math.min(B.d(330), textW(g, t('tag'), ts)) + B.d(26)
      slideIn(g, ap(o, 0.1, 0.5), -B.d(24), () => {
        bar(g, B.x(28), B.y(275), w, B.d(50), { fill: yc, edge: '', ew: 0, r: B.d(8) })
        line(g, t('tag'), B.x(41), B.y(301), ts)
      })
    })
    mod(o, 'list', '编号清单', () => {
      const lk = boxLook(o, B, 0.7, 10, 0)
      const items = listOf(t('items')).slice(0, 4)
      const ts = HEI(B.k(37), pcol(o, 'ink', '字色', '#FFFFFF'), 800, { align: 'left', maxW: B.d(300) })
      const tw = Math.max(0, ...items.map((s) => Math.min(B.d(300), textW(g, s, ts))))
      const w = Math.max(B.d(235), B.d(70) + tw + B.d(18))
      items.forEach((s, i) => {
        const y = B.y(368 + i * 66)
        slideIn(g, ap(o, 0.3 + i * 0.15, 0.5), -B.d(30), () => {
          bar(g, B.x(35), y - B.d(26), w, B.d(52), lk)
          c.beginPath()
          c.arc(B.x(62), y, B.d(22), 0, TAU)
          c.fillStyle = yc
          c.fill()
          line(g, String(i + 1), B.x(62), y + B.d(1), HEI(B.k(30), INK, 900, { align: 'center' }))
          line(g, s, B.x(105), y, ts)
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 10 左上大号黄圆泡「01」+ 小黄圆「01」+ 第一步 + 黑底两行 + 底部黄色进度条（c10，434 × 566）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p39-step-progress',
  name: '大号01圆泡·第一步·黑底字框·进度条',
  board: { W: 434, H: 566 },
  texts: [
    ['big', '大编号', '01'],
    ['num', '小编号', '01'],
    ['step', '步骤名', '第一步'],
    ['l1', '第一行', '首先我们需要'],
    ['l2', '第二行', '准备好工具']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const c = o.c
    const yc = pcol(o, 'yCol', '黄色', YEL)
    mod(o, 'big', '大号圆泡', () => {
      const [x, y] = B.p(79, 88)
      pop(g, ap(o, 0.1, 0.5), x, y, () => {
        const R = B.d(55)
        c.save()
        c.shadowColor = 'rgba(0,0,0,0.3)'
        c.shadowBlur = B.d(10)
        c.shadowOffsetY = B.d(3)
        c.beginPath()
        c.arc(x, y, R, 0, TAU)
        c.fillStyle = yc
        c.fill()
        c.restore()
        // 两个尖角：正下方偏左一个尾巴、右下一个小尖
        const spike = (deg: number, half: number, len: number): void => {
          const a = (deg * Math.PI) / 180
          const da = (half * Math.PI) / 180
          c.beginPath()
          c.moveTo(x + Math.cos(a - da) * (R - B.d(4)), y + Math.sin(a - da) * (R - B.d(4)))
          c.lineTo(x + Math.cos(a) * (R + len), y + Math.sin(a) * (R + len))
          c.lineTo(x + Math.cos(a + da) * (R - B.d(4)), y + Math.sin(a + da) * (R - B.d(4)))
          c.closePath()
          c.fillStyle = yc
          c.fill()
        }
        spike(92, 13, B.d(17))
        spike(44, 8, B.d(12))
        line(g, t('big'), x, y + B.d(2), HEI(B.k(62), INK, 900, { align: 'center', maxW: B.d(92) }))
      })
    })
    mod(o, 'step', '小编号 + 步骤名', () => {
      const [x, y] = B.p(74, 345)
      slideIn(g, ap(o, 0.25, 0.5), -B.d(24), () => {
        c.beginPath()
        c.arc(x, y, B.d(33), 0, TAU)
        c.fillStyle = yc
        c.fill()
        line(g, t('num'), x, y + B.d(1), HEI(B.k(36), INK, 900, { align: 'center', maxW: B.d(54) }))
        line(g, t('step'), B.x(124), B.y(352), HEI(B.k(28), pcol(o, 'ink', '字色', '#FFFFFF'), 700, { align: 'left', maxW: B.d(260), shadow: 'rgba(0,0,0,0.5)' }))
      })
    })
    mod(o, 'box', '黑底两行', () => {
      const ts = HEI(B.k(40), pcol(o, 'ink', '字色', '#FFFFFF'), 800, { align: 'left', maxW: B.d(330) })
      const tw = Math.max(textW(g, t('l1'), ts), textW(g, t('l2'), ts))
      const w = Math.max(B.d(269), Math.min(B.d(370), tw + B.d(40)))
      rise(g, ap(o, 0.35, 0.55), B.d(18), () => {
        bar(g, B.x(55), B.y(378), w, B.d(124), boxLook(o, B, 0.75, 12, 0))
        line(g, t('l1'), B.x(75), B.y(418), ts)
        line(g, t('l2'), B.x(75), B.y(467), ts)
      })
    })
    mod(o, 'bar', '进度条', () => {
      const k = ap(o, 0.55, 0.5)
      if (k <= 0) return
      const x0 = B.x(57)
      const x1 = B.x(404)
      const y = B.y(527)
      const p = pnum(o, 'barP', '播放进度', 0.59, 0, 1, 0.01) * eo(ap(o, 0.65, 1))
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      c.lineCap = 'round'
      c.lineWidth = B.d(6)
      c.beginPath()
      c.moveTo(x0, y)
      c.lineTo(x1, y)
      c.strokeStyle = 'rgba(255,255,255,0.38)'
      c.stroke()
      if (p > 0.001) {
        c.beginPath()
        c.moveTo(x0, y)
        c.lineTo(x0 + (x1 - x0) * p, y)
        c.strokeStyle = yc
        c.stroke()
      }
      c.beginPath()
      c.arc(B.x(64), y, B.d(9), 0, TAU)
      c.fillStyle = yc
      c.fill()
      c.restore()
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 11 斜放的黑色笔刷横幅（上沿一道黄笔刷）+ 黄圆勾「总结一下：」+ 白字 + 红笔刷下划线（c11，432 × 566）
// 横幅、字、下划线一起转 -6°（参考下划线和横幅同一个斜度）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p39-summary-brush',
  name: '黑笔刷横幅·总结一下·红色下划线',
  board: { W: 432, H: 566 },
  texts: [
    ['head', '标题（*黄字*）', '*总结*一下：'],
    ['body', '正文', '关键是坚持+方法']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const c = o.c
    const yc = pcol(o, 'yCol', '黄色', YEL)
    const [x, y] = B.p(212, 457)
    mod(o, 'banner', '黑笔刷横幅', () =>
      tilt(g, x, y, -6, () => {
        const fill = rgba(pcol(o, 'boxCol', '横幅颜色', '#0E0E10'), pnum(o, 'boxA', '横幅不透明度', 0.92, 0, 1, 0.01))
        brushBlock(g, -B.d(184), -B.d(64), B.d(368), B.d(127), fill, eo(ap(o, 0.1, 0.6)), 6)
        brushBlock(g, -B.d(137), -B.d(80), B.d(280), B.d(13), yc, eo(ap(o, 0.35, 0.5)), 9)
      })
    )
    mod(o, 'text', '标题 + 正文', () =>
      tilt(g, x, y, -6, () => {
        const [dx, dy] = [-B.d(122), -B.d(35)]
        pop(g, ap(o, 0.35, 0.5), dx, dy, () => {
          c.beginPath()
          c.arc(dx, dy, B.d(26), 0, TAU)
          c.fillStyle = yc
          c.fill()
          glyph(g, 'check', dx, dy, B.k(15), INK, { lw: B.k(4.6) })
        })
        const ink = pcol(o, 'ink', '字色', '#FFFFFF')
        rise(g, ap(o, 0.42, 0.5), B.d(12), () => line(g, t('head'), -B.d(82), -B.d(36), HEI(B.k(40), ink, 900, { align: 'left', maxW: B.d(250), accent: yc })))
        rise(g, ap(o, 0.55, 0.5), B.d(12), () => line(g, t('body'), B.d(19), B.d(33), HEI(B.k(38), ink, 900, { align: 'center', maxW: B.d(330) })))
        swash(g, -B.d(104), B.d(80), B.d(153), B.d(74), pcol(o, 'red', '下划线颜色', RED), ap(o, 0.7, 0.5), B.k(10), 0.1)
      })
    )
  }
})

// ═══════════════════════════════════════════════════════════════════
// 12 黑色大圆角框（上沿黄线）+ 红心「点赞 评论 关注」+ 青色「一起变更好！」+ 黄闪光（c12，436 × 566）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p39-like-follow',
  name: '黑色圆角框·点赞评论关注·一起变更好',
  board: { W: 436, H: 566 },
  texts: [
    ['l1', '第一行', '点赞  评论  关注'],
    ['l2', '第二行（青字）', '一起变更好！']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const c = o.c
    const yc = pcol(o, 'yCol', '黄色', YEL)
    mod(o, 'box', '黑框 + 黄沿', () => {
      const x0 = B.x(19)
      const y0 = B.y(378)
      const w = B.d(390)
      const h = B.d(152)
      const r = B.d(45)
      pop(g, ap(o, 0.1, 0.5), x0 + w / 2, y0 + h / 2, () => {
        bar(g, x0, y0, w, h, { fill: rgba(pcol(o, 'boxCol', '底框颜色', '#08080A'), pnum(o, 'boxA', '底框不透明度', 0.85, 0, 1, 0.01)), edge: '', ew: 0, r })
        // 上沿黄线：顺着圆角描一圈，只留上面那截，两头渐隐
        const gr = c.createLinearGradient(B.x(44), 0, B.x(384), 0)
        gr.addColorStop(0, rgba(yc, 0))
        gr.addColorStop(0.16, yc)
        gr.addColorStop(0.84, yc)
        gr.addColorStop(1, rgba(yc, 0))
        c.save()
        c.beginPath()
        c.rect(x0 - B.d(6), y0 - B.d(6), w + B.d(12), B.d(26))
        c.clip()
        c.beginPath()
        rrSub(c, x0, y0, w, h, r)
        c.strokeStyle = gr
        c.lineWidth = B.d(4)
        c.stroke()
        c.restore()
      })
    })
    mod(o, 'text', '两行字', () => {
      rise(g, ap(o, 0.3, 0.5), B.d(12), () => {
        // 参考红心宽 ≈46、中心 x75
        fillIco(g, 'heart', B.x(75), B.y(430), B.k(34), pcol(o, 'heart', '心形颜色', RED))
        line(g, t('l1'), B.x(108), B.y(430), HEI(B.k(37), pcol(o, 'ink', '字色', '#FFFFFF'), 900, { align: 'left', maxW: B.d(285) }))
      })
      rise(g, ap(o, 0.45, 0.5), B.d(12), () => line(g, t('l2'), B.x(212), B.y(490), HEI(B.k(37), pcol(o, 'cyan', '第二行字色', CYAN), 900, { align: 'center', maxW: B.d(340) })))
    })
    mod(o, 'spark', '黄闪光', () => {
      const k = ap(o, 0.6, 0.5)
      burst(
        g,
        B.x(60),
        B.y(506),
        [
          [118, B.d(5), B.d(20)],
          [150, B.d(5), B.d(22)],
          [182, B.d(5), B.d(18)]
        ],
        yc,
        B.d(4.5),
        k
      )
      burst(
        g,
        B.x(370),
        B.y(506),
        [
          [-2, B.d(5), B.d(18)],
          [30, B.d(5), B.d(22)],
          [62, B.d(5), B.d(20)]
        ],
        yc,
        B.d(4.5),
        k
      )
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 13 四行各自黑底、左对齐（c13，442 × 556）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p39-four-boxes',
  name: '四行黑底左齐字幕',
  board: { W: 442, H: 556 },
  texts: [
    ['l1', '第一行', '其实很多人都在追求'],
    ['l2', '第二行', '快速的成功'],
    ['l3', '第三行', '但真正重要的是'],
    ['l4', '第四行', '持续的积累']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    mod(o, 'text', '四行字幕', () => {
      const lk = boxLook(o, B, 0.7, 8, 0.3)
      const ts = HEI(B.k(33), pcol(o, 'ink', '字色', '#FFFFFF'), 800, { align: 'left', maxW: B.d(370) })
      const keys = ['l1', 'l2', 'l3', 'l4']
      keys.forEach((key, i) => slideIn(g, ap(o, 0.1 + i * 0.15, 0.5), -B.d(26), () => boxLine(g, t(key), B.x(38), B.y(351 + i * 48.3), ts, B.d(46), B.d(12), lk, 'left')))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 14 黑描边斜排大字（「很有用！」黄）+ 字下黄笔刷扫线 + 右上黄色绕圈上扬箭头（c14，434 × 556）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p39-curl-arrow',
  name: '斜排大字·黄笔刷扫线·绕圈上扬箭头',
  board: { W: 434, H: 556 },
  texts: [
    ['l1', '第一行', '这个方法'],
    ['l2', '第二行（*黄字*）', '真的*很有用！*']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const yc = pcol(o, 'yCol', '黄色', YEL)
    const ink = pcol(o, 'ink', '字色', '#FFFFFF')
    mod(o, 'arrow', '绕圈箭头', () => {
      const pts = chain(
        bez(B.p(290, 326), B.p(330, 312), B.p(372, 282), B.p(366, 256)),
        bez(B.p(366, 256), B.p(361, 232), B.p(330, 236), B.p(336, 256)),
        bez(B.p(336, 256), B.p(342, 276), B.p(384, 248), B.p(402, 172))
      )
      arrowK(g, pts, ap(o, 0.55, 0.7), yc, B.d(5), B.d(14))
    })
    mod(o, 'swash', '黄扫线', () => swash(g, B.x(92), B.y(522), B.x(342), B.y(450), yc, ap(o, 0.45, 0.5), B.k(16), 0.2))
    mod(o, 'l1', '第一行', () => rise(g, ap(o, 0.1, 0.5), B.d(18), () => tilt(g, B.x(40), B.y(375), -8, () => line(g, t('l1'), 0, 0, bigTs(B, 58, ink, 300, yc, 'left')))))
    mod(o, 'l2', '第二行', () => rise(g, ap(o, 0.25, 0.5), B.d(18), () => tilt(g, B.x(40), B.y(470), -8, () => line(g, t('l2'), 0, 0, bigTs(B, 66, ink, 380, yc, 'left')))))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 15 右侧竖排黑胶囊（「点点」黄）+ 胶囊上方黄太阳（c15，432 × 556；横屏 / 方屏胶囊贴右边）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p39-vertical-pill',
  name: '右侧竖排黑胶囊字幕·太阳图标',
  board: { W: 432, H: 556, gx: [[340, 1]] },
  texts: [['v', '竖排文字（*黄字*）', '每天进步一*点点*']],
  cells: [host()],
  over: (o, t, g, B) => {
    const c = o.c
    const yc = pcol(o, 'yCol', '黄色', YEL)
    const chars: Array<[string, boolean]> = []
    richSegs(t('v')).forEach((s) => {
      for (const ch of s.s) if (ch.trim()) chars.push([ch, s.hi])
    })
    const n = Math.min(chars.length, 12)
    const step = B.d(40.5)
    const x = B.x(384)
    const y0 = B.y(85)
    const h = Math.max(B.d(80), n * step + B.d(28))
    mod(o, 'pill', '竖胶囊', () => {
      const k = ap(o, 0.1, 0.55)
      if (k <= 0) return
      const fill = rgba(pcol(o, 'boxCol', '胶囊颜色', '#0B0B0D'), pnum(o, 'boxA', '胶囊不透明度', 0.9, 0, 1, 0.01))
      c.save()
      c.beginPath()
      c.rect(x - B.d(40), y0 - B.d(4), B.d(80), (h + B.d(8)) * eo(k))
      c.clip()
      bar(g, x - B.d(28.5), y0, B.d(57), h, { fill, edge: 'rgba(255,255,255,0.18)', ew: B.d(1.5), r: B.d(28) })
      c.restore()
    })
    mod(o, 'text', '竖排字', () => {
      const ink = pcol(o, 'ink', '字色', '#FFFFFF')
      chars.slice(0, n).forEach(([ch, hi], i) =>
        rise(g, ap(o, 0.3 + i * 0.06, 0.35), B.d(10), () => line(g, ch, x, y0 + B.d(30) + i * step, HEI(B.k(33), hi ? yc : ink, 900, { align: 'center', maxW: B.d(44) })))
      )
    })
    mod(o, 'sun', '太阳', () => {
      const [sx, sy] = B.p(385, 50)
      pop(g, ap(o, 0.2, 0.5), sx, sy, () => sun(g, sx, sy, B.d(16), yc))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 16 黑描边斜排大字（「好方法！」黄）+ 字下之字形黄扫线 + 左上 / 右侧黄闪光（c16，436 × 556）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p39-zigzag',
  name: '斜排大字·之字黄扫线·闪光',
  board: { W: 436, H: 556 },
  texts: [
    ['l1', '第一行', '别错过'],
    ['l2', '第二行（*黄字*）', '这个*好方法！*']
  ],
  cells: [host()],
  over: (o, t, g, B) => {
    const yc = pcol(o, 'yCol', '黄色', YEL)
    const ink = pcol(o, 'ink', '字色', '#FFFFFF')
    mod(o, 'swash', '之字扫线', () => {
      const pts = chain(
        bez(B.p(150, 506), B.p(220, 494), B.p(290, 470), B.p(338, 462)),
        bez(B.p(338, 462), B.p(372, 457), B.p(290, 486), B.p(250, 500)),
        bez(B.p(250, 506), B.p(200, 520), B.p(380, 530), B.p(424, 540))
      )
      arrowK(g, pts, ap(o, 0.45, 0.7), yc, B.d(7), 0, 'rgba(0,0,0,0.25)')
    })
    mod(o, 'l1', '第一行', () => rise(g, ap(o, 0.1, 0.5), B.d(18), () => tilt(g, B.x(70), B.y(387), -8, () => line(g, t('l1'), 0, 0, bigTs(B, 66, ink, 320, yc, 'left')))))
    mod(o, 'l2', '第二行', () => rise(g, ap(o, 0.25, 0.5), B.d(18), () => tilt(g, B.x(86), B.y(470), -8, () => line(g, t('l2'), 0, 0, bigTs(B, 54, ink, 340, yc, 'left')))))
    mod(o, 'spark', '黄闪光', () => {
      const k = ap(o, 0.6, 0.5)
      burst(
        g,
        B.x(76),
        B.y(368),
        [
          [-165, B.d(10), B.d(42)],
          [-135, B.d(12), B.d(46)],
          [-105, B.d(10), B.d(42)]
        ],
        yc,
        B.d(6),
        k
      )
      burst(
        g,
        B.x(360),
        B.y(452),
        [
          [-50, B.d(16), B.d(40)],
          [-22, B.d(16), B.d(42)],
          [6, B.d(16), B.d(38)]
        ],
        yc,
        B.d(5),
        k
      )
    })
  }
})
