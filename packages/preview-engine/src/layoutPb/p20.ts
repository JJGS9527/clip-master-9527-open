/**
 * 排版 · 口播出镜 深蓝发光（「排版/eS2Da」9 款竖版口播出镜布局：深蓝底 + 白粗边人像 + 半透明玻璃胶囊 / 卡片）：
 * 超大圆人像 + 右上关键词集群、右人像 + 左 2×2 素材、居中圆 + 四张斜向素材、上宽人像 + 底部长栏、双圆垂直叠放、
 * 左椭圆 + 曲线路径关键词、居中人像 + 浮动立体图标、左上大标题 + 小素材组 + 右下椭圆、六边形关键词环绕。
 * 每张卡顶上的蓝色编号 + 两行说明（「1 超大圆形人物遮罩 + 右上关键词集群」）是图集标注，不做进画面。
 *
 * 量法：参考卡放大 2 倍裁图（_tmp_pb/p20/cNN.png，卡宽 ≈ 490 像素 = 100 单位，编号说明之下才是版面），
 * 竖向按 9:16 重新排开。版面坐标见 elsTalk.ts。
 */
import { type Pt, line } from './els'
import { type D, type O, type TIco, HEI, block, capsule, card, cellIn, dashArc, dot, edge, hexPath, ico3d, icosOf, items, kAt, mod, oval, path, pcol, personEdge, popAt, rect, rise, talk, tico, who } from './elsTalk'
import { cc, cellSub } from './kit'

const W = '#FFFFFF'
const SH = 'rgba(0,0,0,0.4)'
/** 人像描边：白粗边 + 一圈淡蓝光晕 */
const RING = { col: '#F4F7FC', w: 1.5, shadow: 'rgba(150,190,255,0.5)', blur: 3.4 }

/** 一块整体乘透明度 */
function withA(o: O, a: number, fn: () => void): void {
  if (a <= 0) return
  o.c.save()
  o.c.globalAlpha *= Math.min(1, a)
  fn()
  o.c.restore()
}

/** 素材格白边（跟着格子淡入，不做元件） */
function matEdges(o: O, d: D, from: number, n: number, lw = 1.2): void {
  const col = pcol(o, 'matEdge', '素材白边颜色', '#F4F7FC')
  for (let i = from; i < from + n; i += 1) edge(o, d, i, col, lw, cellIn(o, i), 'rgba(150,190,255,0.35)', 2.6)
}

/** Catmull-Rom 平滑曲线采样（像素点） */
function smooth(pts: Pt[], seg = 10): Pt[] {
  const out: Pt[] = []
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[Math.max(0, i - 1)]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[Math.min(pts.length - 1, i + 2)]
    for (let j = 0; j < seg; j += 1) {
      const t = j / seg
      const t2 = t * t
      const t3 = t2 * t
      const f = (a: number, b: number, c: number, e: number): number => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - e) * t2 + (-a + 3 * b - 3 * c + e) * t3)
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])])
    }
  }
  out.push(pts[pts.length - 1])
  return out
}

// ═══════════════════════════════════════════════════════════════════
// 01 超大圆形人物遮罩 + 右上关键词集群：左下一个超大白边圆人像（左边出画），右上一簇玻璃胶囊 + 两颗浅蓝圆钮，
// 散落小光点；右下一行小字
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p20-huge-circle',
  name: '高效专注·超大圆右上关键词集群',
  theme: 'deep',
  a: '#9DB8DE',
  texts: [
    ['big', '大胶囊', '高效 / 专注 / 成长'],
    ['tag1', '小胶囊', '时间管理'],
    ['tag2', '浅色胶囊 1', '思维升级'],
    ['tag3', '浅色胶囊 2', '行动清单'],
    ['icons', '两颗圆钮图标', '循环/互动'],
    ['end', '右下小字', '让效率成为习惯']
  ],
  cells: [who(oval(30.5, 117, 88))],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, RING)
    mod(o, 'big', '大胶囊', () => {
      popAt(g, kAt(o, 0.1, 0, 0, 0.5), d.x(61), d.y(34), () => capsule(g, t('big'), d.x(61), d.y(34), 13.2, 'glass', HEI(6.1, W, 700), d.S * 69, 'rgba(36,62,96,0.82)'))
    })
    mod(o, 'tag1', '小胶囊', () => {
      popAt(g, kAt(o, 0.2, 0, 0, 0.5), d.x(44.9), d.y(52.5), () => capsule(g, t('tag1'), d.x(44.9), d.y(52.5), 9.8, 'glass', HEI(4.4, W, 600), d.S * 28.8, 'rgba(48,74,108,0.85)'))
    })
    mod(o, 'knobs', '圆钮', () => {
      const ic = icosOf(t('icons'), ['refresh', 'chat'])
        ;[70.1, 88.4].forEach((x, i) =>
          popAt(g, kAt(o, 0.28, i, 0.08, 0.5), d.x(x), d.y(54), () => {
            const c = g.c
            const [px, py] = d.p(x, 54)
            const R = d.s(7.1)
            c.save()
            const rg = c.createRadialGradient(px - R * 0.3, py - R * 0.35, R * 0.1, px, py, R)
            rg.addColorStop(0, '#F4F8FF')
            rg.addColorStop(1, o.a)
            c.shadowColor = 'rgba(150,190,255,0.45)'
            c.shadowBlur = d.s(2.4)
            c.beginPath()
            c.arc(px, py, R, 0, Math.PI * 2)
            c.fillStyle = rg
            c.fill()
            c.restore()
            tico(g, ic[i], px, py, 3.4, '#3A5D99', { solid: i === 1, lw: 0.15 })
          })
        )
    })
    mod(o, 'tags', '浅色胶囊', () => {
      const ink = pcol(o, 'tagInk', '字色', '#1C2C4A')
        ;[
          ['tag2', 77, 76],
          ['tag3', 80.5, 97]
        ].forEach(([key, x, y], i) =>
          popAt(g, kAt(o, 0.36, i, 0.1, 0.5), d.x(x as number), d.y(y as number), () =>
            capsule(g, t(key as string), d.x(x as number), d.y(y as number), 10.4, 'white', HEI(4.6, ink, 700), d.S * 29, 'rgba(222,232,246,0.95)')
          )
        )
    })
    mod(o, 'dots', '小光点', () => {
      const k = kAt(o, 0.3, 0, 0, 0.8)
      const pts: Array<[number, number, number]> = [
        [16.7, 30, 1.1],
        [20.7, 35, 1.5],
        [13.2, 45, 1.1],
        [19.3, 47, 0.7],
        [70.7, 128, 0.85],
        [75.2, 128, 0.85],
        [79.3, 127.6, 0.85],
        [93.9, 87, 0.65]
      ]
      pts.forEach(([x, y, r], i) => withA(o, k * (o.thumb ? 1 : 0.7 + 0.3 * Math.sin(o.t * 2 + i)), () => dot(g, ...d.p(x, y), r, '#DCE7FA', 0.8)))
      dashArc(g, ...d.p(85.4, 118), d.s(2.4), 0, Math.PI * 2, 'rgba(230,238,255,0.9)', 0.42, null, k)
    })
    mod(o, 'end', '右下小字', () => {
      rise(g, kAt(o, 0.6, 0, 0, 0.5), () => line(g, t('end'), d.x(95.5), d.y(160), HEI(4.6, pcol(o, 'endInk', '字色', W), 600, { align: 'right', maxW: d.S * 30, shadow: SH })))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 02 软圆角矩形人物全右 + 左侧 2×2 素材格：右边一条高圆角人像，左边四张圆角素材（底部一截浅色渐层写说明）
// ═══════════════════════════════════════════════════════════════════
const X02 = [3.1, 31.3]
const Y02 = [26, 92]
const HOLD02: TIco[] = ['pen', 'clip', 'plant', 'book']
talk({
  id: 'p20-right-grid4',
  name: '灵感笔记·右人像左2x2素材',
  theme: 'deep',
  a: '#B9CBE6',
  round: 0.1,
  texts: [['labels', '四格说明（/ 分隔）', '灵感笔记本/计划清单/专注环境/知识书籍']],
  cells: [who(rect(58.5, 26, 39, 128)), ...[0, 1, 2, 3].map((i) => rect(X02[i % 2], Y02[i >> 1], 26.4, 62, { hold: HOLD02[i] }))],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, { ...RING, w: 0.5 })
    const ink = pcol(o, 'labelInk', '说明字色', '#1B2740')
    const band = pcol(o, 'labelBg', '说明底色', '#EEF2F8')
    items(t('labels'), 4).forEach((s, i) => {
      const q = cc(o, i + 1)
      withA(o, cellIn(o, i + 1), () => {
        const c = g.c
        // 格子底部一截浅色渐层（贴着格子的圆角裁）
        c.save()
        c.beginPath()
        cellSub(o, i + 1)
        c.clip()
        const y0 = q.b - d.S * 16
        const lg = c.createLinearGradient(0, y0, 0, q.b)
        lg.addColorStop(0, 'rgba(238,242,248,0)')
        lg.addColorStop(0.45, band)
        lg.addColorStop(1, band)
        c.fillStyle = lg
        c.fillRect(q.x, y0, q.w, q.b - y0)
        c.restore()
        line(g, s, q.cx, q.b - d.S * 5.6, HEI(4.4, ink, 800, { align: 'center', maxW: q.w - d.S * 2 }))
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 03 圆形居中人物 + 四张斜向素材卡：中间白边圆人像，四角四张转 45° 的圆角菱形素材（下半写说明），几颗小白点 + 细线
// ═══════════════════════════════════════════════════════════════════
const D03: Array<[number, number, TIco]> = [
  [24.3, 49, 'image'],
  [76.5, 49, 'gem'],
  [23.3, 135, 'image'],
  [76.5, 135, 'image']
]
const SIDE03 = 30
talk({
  id: 'p20-diamond-cards',
  name: '高级面料·居中圆四张斜向素材',
  theme: 'deep',
  a: '#DCE6F4',
  round: 0.12,
  texts: [['labels', '四张说明（/ 分隔）', '高级面料/天然大理石/原木纹理/柔软触感']],
  cells: [who(oval(49.6, 92, 52)), ...D03.map(([x, y, h]) => rect(x - SIDE03 / 2, y - SIDE03 / 2, SIDE03, SIDE03, { rotate: 45, hold: h }))],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, RING)
    matEdges(o, d, 1, 4, 0.5)
    mod(o, 'dots', '小白点 + 细线', () => {
      const k = kAt(o, 0.4, 0, 0, 0.6)
      const pts: Array<[number, number, number, number]> = [
        [49.6, 49, 0, 1],
        [20.2, 92, 1, 0],
        [79, 94, -1, 0],
        [49.6, 135, 0, -1]
      ]
      pts.forEach(([x, y, dx, dy]) => {
        withA(o, k, () => dot(g, ...d.p(x, y), 0.9, W, 1))
        path(g, [d.p(x + dx * 2.2 + dy * 1.6, y + dy * 2.2 - dx * 1.6), d.p(x + dx * 8 + dy * 5, y + dy * 8 - dx * 5)], 'rgba(210,224,248,0.6)', 0.22, k)
      })
    })
    const ink = pcol(o, 'labelInk', '说明字色', W)
    items(t('labels'), 4).forEach((s, i) => {
      const q = cc(o, i + 1)
      withA(o, cellIn(o, i + 1), () => line(g, s, q.cx, q.cy + d.S * 8.4, HEI(4.4, ink, 800, { align: 'center', maxW: d.S * 22, shadow: SH })))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 04 圆角矩形人物在上 + 底部长关键词栏：上面一张宽圆角人像，下面一块玻璃面板（大字 + 两头带点的细线 + 一行小字）
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p20-wide-top-bar',
  name: '美学设计·上宽人像底部长栏',
  theme: 'deep',
  a: '#DCE6F4',
  round: 0.05,
  texts: [
    ['t', '栏标题', '美学 / 设计 / 灵感'],
    ['sub', '栏小字', '发现生活中的美 · 设计更好的未来']
  ],
  cells: [who(rect(3.7, 18, 93.5, 90))],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, { ...RING, w: 0.5 })
    mod(o, 'panel', '底部长栏', () => {
      const k = kAt(o, 0.1, 0, 0, 0.55)
      rise(g, k, () => {
        card(g, d.x(3.7), d.y(114), d.S * 93.5, d.S * 42, 3.6, 'glass', pcol(o, 'panelCol', '栏颜色', 'rgba(30,56,90,0.72)'), 'rgba(170,196,230,0.45)')
        line(g, t('t'), d.x(50), d.y(126.5), HEI(7.2, W, 800, { align: 'center', maxW: d.S * 86 }))
        line(g, t('sub'), d.x(50), d.y(148), HEI(4.9, 'rgba(255,255,255,0.92)', 500, { align: 'center', maxW: d.S * 86 }))
      })
      const kl = kAt(o, 0.35, 0, 0, 0.6)
      path(g, [d.p(50, 137.5), d.p(84, 137.5)], 'rgba(220,232,250,0.45)', 0.25, kl)
      path(g, [d.p(50, 137.5), d.p(16, 137.5)], 'rgba(220,232,250,0.45)', 0.25, kl)
      withA(o, kl, () => {
        ;[
          [10.5, 0.75],
          [13.6, 0.45],
          [86.4, 0.45],
          [89.5, 0.75]
        ].forEach(([x, r]) => dot(g, ...d.p(x, 137.5), r, W))
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 05 双圆形遮罩（人物 + 素材）垂直堆叠：上面白边圆人像，下面白边圆素材，最下压一颗玻璃胶囊写说明
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p20-stack-circles',
  name: '材质灵感板·双圆上下叠',
  theme: 'deep',
  a: '#DCE6F4',
  texts: [['tag', '说明胶囊', '材质灵感板']],
  cells: [who(oval(48, 56, 60)), oval(48, 119, 62, 62, { hold: 'image' })],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, RING)
    matEdges(o, d, 1, 1, RING.w)
    mod(o, 'tag', '说明胶囊', () => {
      popAt(g, kAt(o, 0.5, 0, 0, 0.5), d.x(48), d.y(152), () => capsule(g, t('tag'), d.x(48), d.y(152), 9.3, 'glass', HEI(5, W, 700), d.S * 42.4, 'rgba(40,64,98,0.9)'))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 06 圆形人物在左 + 曲线路径环绕关键词：左边白边椭圆人像，右边一条发光的 S 形曲线从上绕到下（带箭头），沿线四个关键词
// ═══════════════════════════════════════════════════════════════════
const PATH06: Pt[] = [
  [52, 30],
  [70, 26.5],
  [87, 38],
  [80, 55],
  [63, 64],
  [70, 78],
  [86, 92],
  [78, 110],
  [56, 121],
  [33, 132],
  [26, 145],
  [36, 158],
  [60, 162]
]
const W06: Array<[number, number]> = [
  [64.5, 30.8],
  [75, 68],
  [66, 108],
  [38.5, 146]
]
talk({
  id: 'p20-curve-path',
  name: '创意灵感·左椭圆曲线路径',
  theme: 'deep',
  a: '#9EC0F4',
  texts: [['words', '沿线四个词（/ 分隔）', '创意/灵感/突破/实现']],
  cells: [who(oval(28.7, 74, 48.6, 60))],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, RING)
    mod(o, 'path', '发光曲线', () => {
      const k = kAt(o, 0.05, 0, 0, 1.4)
      const pts = smooth(PATH06.map(([x, y]) => d.p(x, y)), 12)
      // 曲线颜色 = 主色（元件自己的「主色」能单独改）
      const col = o.a
      const c = g.c
      c.save()
      c.shadowColor = col
      c.shadowBlur = d.s(2.4)
      path(g, pts, col, 1.1, k, null, 3.2)
      c.restore()
      path(g, pts, 'rgba(255,255,255,0.65)', 0.3, k)
      // 中段一个箭头
      if (k > 0.55) {
        const i = Math.floor(pts.length * 0.4)
        path(g, [pts[i - 2], pts[i]], col, 1.1, 1, null, 2.6)
      }
      withA(o, k, () => {
        dot(g, ...pts[0], 0.9, W, 1)
        dot(g, ...d.p(21.5, 140), 0.8, W, 1)
        dot(g, ...d.p(89, 96), 0.7, W, 1)
        dot(g, ...d.p(52, 104), 0.7, W, 1)
      })
    })
    mod(o, 'words', '沿线关键词', () => {
      items(t('words'), 4).forEach((s, i) => {
        const [x, y] = W06[i]
        rise(g, kAt(o, 0.35, i, 0.25, 0.5), () => line(g, s, d.x(x), d.y(y), HEI(6.2, pcol(o, 'wordInk', '字色', W), 800, { align: 'center', maxW: d.S * 30, shadow: SH })))
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 07 圆角矩形人物居中 + 浮动 3D 风格素材图标：中间圆角人像，四周五个浅蓝玻璃质感的立体小图标（方块 / 铅笔 / 钻石 / 扭结 / 叠层）+ 说明
// ═══════════════════════════════════════════════════════════════════
// 图标大小按参考量（方块宽 ≈ 16 单位、铅笔长 ≈ 20 单位）
const I07: Array<[number, number, number, 'cube' | 'pencil' | 'gem' | 'knot' | 'stack', number, number]> = [
  [15.2, 41, 9, 'cube', 15.2, 59],
  [49.8, 32, 10, 'pencil', 48.8, 50],
  [83.3, 41, 8.8, 'gem', 83.3, 59],
  [14, 127, 9, 'knot', 14.6, 146],
  [84.3, 131, 9, 'stack', 84.3, 151]
]
talk({
  id: 'p20-float-3d',
  name: '设计资源·居中人像浮动立体图标',
  theme: 'deep',
  // 图标围着人像一圈，横屏分栏会把图标和说明字拆开；横屏 / 方屏改成左右两列图标往两边拉开，人像和铅笔留在中间
  cuts: false,
  gx: [
    [0, 0.2],
    [30, 0.3],
    [70, 0.3],
    [100, 0.2]
  ],
  a: '#8FB4F2',
  round: 0.08,
  texts: [['labels', '五个说明（/ 分隔）', '色彩灵感/设计草图/材质贴图/灵感线条/设计资源']],
  cells: [who(rect(26, 60, 47.6, 80))],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, { ...RING, w: 0.8 })
    mod(o, 'icons', '立体图标', () => {
      // 图标颜色 = 主色（元件自己的「主色」能单独改）
      const tint = o.a
      const labels = items(t('labels'), 5)
      I07.forEach(([x, y, r, kind, lx, ly], i) => {
        const bob = o.thumb ? 0 : Math.sin(o.t * 1.3 + i * 1.1) * 0.9
        popAt(g, kAt(o, 0.15, i, 0.1, 0.5), d.x(x), d.y(y), () => {
          ico3d(g, kind, d.x(x), d.y(y + bob), r, tint)
          line(g, labels[i] ?? '', d.x(lx), d.y(ly), HEI(4.6, W, 800, { align: 'center', maxW: d.S * 26, shadow: SH }))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 08 圆形人物在右下 + 左上大标题 + 小素材组：左上两行白色大字 + 一行小字，左下三块玻璃方块（视频 / 文档 / 图表），右下白边椭圆人像
// ═══════════════════════════════════════════════════════════════════
type Tile = [number, number, number, number, TIco]
const T08: Tile[] = [
  [3.7, 92, 20.7, 21.7, 'play'],
  [27, 92, 19, 21.7, 'doc'],
  [27, 117.5, 19, 20.2, 'bars']
]
talk({
  id: 'p20-title-group',
  name: '内容创造价值·左上标题右下圆',
  theme: 'deep',
  a: '#DCE6F4',
  texts: [
    ['t', '大标题', '内容\n创造价值'],
    ['sub', '小字', '有价值的输出 / 才会被看见']
  ],
  cells: [who(oval(73.8, 125, 50, 66))],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, RING)
    mod(o, 't', '大标题', () => {
      rise(g, kAt(o, 0.1, 0, 0, 0.6), () => block(g, t('t'), d.x(6.2), d.y(46.5), HEI(11.1, pcol(o, 'tInk', '字色', W), 900, { align: 'left', maxW: d.S * 88, shadow: SH }), 1.3))
    })
    mod(o, 'sub', '小字', () => {
      rise(g, kAt(o, 0.3, 0, 0, 0.5), () => line(g, t('sub'), d.x(6.2), d.y(75), HEI(4.7, pcol(o, 'subInk', '字色', W), 600, { align: 'left', maxW: d.S * 88 })))
    })
    mod(o, 'tiles', '小素材方块', () => {
      T08.forEach(([x, y, w, h, kind], i) =>
        popAt(g, kAt(o, 0.45, i, 0.1, 0.5), d.x(x + w / 2), d.y(y + h / 2), () => {
          card(g, d.x(x), d.y(y), d.S * w, d.S * h, 2.6, 'glass', 'rgba(70,98,138,0.45)', 'rgba(190,210,240,0.5)')
          if (kind === 'play') {
            const c = g.c
            c.save()
            c.beginPath()
            c.rect(d.x(x + 4), d.y(y + 5), d.S * (w - 8), d.S * (h - 10))
            c.fillStyle = '#E9EFF8'
            c.fill()
            c.restore()
            tico(g, 'play', d.x(x + w / 2), d.y(y + h / 2), 3.2, '#3A5D99', { solid: true, hole: '#E9EFF8' })
          } else tico(g, kind, d.x(x + w / 2), d.y(y + h / 2), 5.6, '#E3EAF6', { solid: true, hole: '#9FB2CE' })
        })
      )
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 09 软圆形人物 + 六边形关键词卡环绕：中间白边圆人像，六块半透明六边形（线稿图标 + 词）围一圈，其中一块是浅色高亮；
// 六边形之间虚线连起来
// ═══════════════════════════════════════════════════════════════════
// 六块贴着圆排一圈（同参考：上下两排离圆心约 40 单位，左右两块半压着圆边）
const H09: Array<[number, number]> = [
  [28.3, 52],
  [68.8, 52],
  [85.3, 90],
  [68.8, 132],
  [27.9, 132],
  [14.7, 90]
]
talk({
  id: 'p20-hex-ring',
  name: '持续学习·六边形关键词环绕',
  theme: 'deep',
  // 六边形环绕人像一圈，横屏分栏会把环拆散
  cuts: false,
  a: '#DCE4EF',
  texts: [
    ['words', '六个词（/ 分隔，从左上顺时针）', '创新/协作/执行力/用户思维/数据驱动/持续学习'],
    ['icons', '图标', '创新/文档/执行力/用户/齿轮/学习'],
    ['hi', '高亮第几块（1–6，0 = 不高亮）', '6']
  ],
  cells: [who(oval(49.2, 92, 50))],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, RING)
    const hx = H09.map(([x, y]) => d.p(x, y))
    mod(o, 'links', '虚线连线', () => {
      const k = kAt(o, 0.1, 0, 0, 0.8)
      for (let i = 0; i < 6; i += 1) {
        const a = hx[i]
        const b = hx[(i + 1) % 6]
        // 只画两个六边形之间露出来的那一段
        const t0 = 0.36
        path(g, [[a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0], [a[0] + (b[0] - a[0]) * (1 - t0), a[1] + (b[1] - a[1]) * (1 - t0)]], 'rgba(220,232,250,0.6)', 0.25, k, [0.8, 0.8])
      }
    })
    mod(o, 'hexes', '六边形卡', () => {
      const ic = icosOf(t('icons'), ['layers', 'doc', 'shield', 'user', 'gear', 'gear'])
      const hi = Math.round(Number(t('hi'))) - 1
      const fill = pcol(o, 'hexCol', '六边形颜色', 'rgba(74,104,146,0.62)')
      items(t('words'), 6).forEach((s, i) => {
        const [x, y] = hx[i]
        popAt(g, kAt(o, 0.2, i, 0.08, 0.5), x, y, () => {
          const c = g.c
          const on = i === hi
          c.save()
          c.beginPath()
          hexPath(c, x, y, d.s(14.6), 0.14)
          c.shadowColor = 'rgba(0,0,0,0.3)'
          c.shadowBlur = d.s(2)
          c.fillStyle = on ? o.a : fill
          c.fill()
          c.shadowColor = 'transparent'
          c.strokeStyle = on ? 'rgba(255,255,255,0.9)' : 'rgba(200,218,244,0.5)'
          c.lineWidth = Math.max(1, d.s(0.22))
          c.stroke()
          c.restore()
          const ink = on ? '#1C2C4A' : W
          tico(g, ic[i], x, y - d.s(3.8), 3.4, ink, { lw: 0.12 })
          line(g, s, x, y + d.s(5.6), HEI(4.4, ink, 800, { align: 'center', maxW: d.S * 25 }))
        })
      })
    })
  }
})
