/**
 * 排版 · 口播出镜 深蓝护肤九款（「排版参考1/排版/vBxkX.jpg」9 款竖版口播模板：深海蓝底 + 白边人像 + 浅色卡 / 磨砂面板，护肤主题）：
 * 大椭圆人像 + 左时间轴 + 右关键词、顶部大素材 + 右下圆角人像、中心圆人像 + 四角拍立得、左软圆人像 + 右曲线关键词流、
 * 上圆人像 + 底部三张素材卡、圆角人像 + 叠加透明关键词面板、右椭圆人像 + 左堆叠素材、圆人像 + 四角拍立得标签、
 * 底部大人像 + 顶部关键词云。
 * 每张卡上方的「1. 圆形人像蒙版 + 左侧时间轴 + 右侧关键词」这类是图集标注，不做进画面。
 *
 * 量法：参考卡放大 2 倍裁图（_tmp_pb/p35/cNN.png，卡宽 490–512 像素 = 100 单位）。参考卡比 9:16 矮（高 128–146 单位），
 * 竖向位置按比例拉开到 DH，字号、图标、圆的大小不拉。版面坐标见 elsTalk.ts。
 */
import { rgba, rrSub } from '../stickerPack/kit'
import { type G, type Pt, line } from './els'
import {
  type D,
  type O,
  type T,
  type TIco,
  HEI,
  arcPts,
  bezier,
  block,
  bubble,
  capsule,
  card,
  cellIn,
  cellPoly,
  dashArc,
  dot,
  edge,
  footLabel,
  icosOf,
  items,
  kAt,
  mod,
  oval,
  path,
  pcol,
  personEdge,
  popAt,
  rad,
  rect,
  rise,
  slide,
  sparkle,
  spline,
  talk,
  tico,
  who
} from './elsTalk'

const W = '#FFFFFF'
const SH = 'rgba(0,0,0,0.38)'
/** 深色款人像描边：白细边 + 一圈淡蓝光 */
const GLOW = { col: '#E9EFFA', w: 0.8, shadow: 'rgba(150,190,255,0.55)', blur: 3.5 }

/** 一块整体乘透明度 */
function withA(o: O, a: number, fn: () => void): void {
  if (a <= 0) return
  o.c.save()
  o.c.globalAlpha *= Math.min(1, a)
  fn()
  o.c.restore()
}

/** 一行（或用 \n 折的几行）字元件；ink 写 null = 跟主色（直接读 o.a，元件自己的「主色」才调得动） */
function heading(
  o: O,
  t: T,
  d: D,
  key: string,
  label: string,
  x: number,
  y: number,
  size: number,
  weight: number,
  delay: number,
  ink: string | null,
  align: 'left' | 'center' | 'right' = 'center',
  maxW = 90,
  shadow = ''
): void {
  mod(o, key, label, () => {
    const col = ink === null ? o.a : pcol(o, `${key}Ink`, '字色', ink)
    const ts = HEI(size, col, weight, { align, maxW: d.S * maxW, ...(shadow ? { shadow } : {}) })
    rise(d.g, kAt(o, delay, 0, 0, 0.55), () => block(d.g, t(key), d.x(x), d.y(y), ts, 1.35))
  })
}

/** 一条文案「标题 说明」按第一个空格拆开 */
function split2(s: string): [string, string] {
  const i = s.search(/\s/)
  return i > 0 ? [s.slice(0, i), s.slice(i + 1).trim()] : [s, '']
}

/** 圆底实心图标（白圆 + 深蓝实心图标，外面一圈柔光） */
function badge(g: G, kind: TIco, x: number, y: number, r: number, bg: string, fg: string, glow = ''): void {
  const c = g.c
  c.save()
  if (glow) {
    c.shadowColor = glow
    c.shadowBlur = r * 0.9 * g.u
  }
  c.beginPath()
  c.arc(x, y, r * g.u, 0, Math.PI * 2)
  c.fillStyle = bg
  c.fill()
  c.restore()
  tico(g, kind, x, y, r * 0.5, fg, { solid: true, hole: bg })
}

/** 一条短横线（主色） */
function rule(o: O, d: D, x: number, y: number, w: number, delay: number): void {
  mod(o, 'rule', '短横线', () => {
    const k = kAt(o, delay, 0, 0, 0.5)
    if (k <= 0) return
    const c = o.c
    c.save()
    c.beginPath()
    rrSub(c, d.x(x), d.y(y), d.S * w * k, d.s(0.8), d.s(0.4))
    c.fillStyle = o.a
    c.fill()
    c.restore()
  })
}

// ═══════════════════════════════════════════════════════════════════
// 01 大椭圆人像 + 左侧时间轴 + 右侧关键词：右边一个大椭圆人像（右边出画、白色柔光边），左边四个白圆图标 + 「步骤 N」+ 一行字，
// 圆之间一根虚线；椭圆右半压四组线稿图标 + 两行字；最下几道淡蓝细波纹
// ═══════════════════════════════════════════════════════════════════
const Y01 = [22.8, 57.6, 93, 128.5]
const K01 = [49.6, 81.9, 116.5, 145]
talk({
  id: 'p35-oval-timeline',
  name: '明确需求·椭圆人像左时间轴右关键词',
  theme: 'marine',
  a: '#1E3C70',
  texts: [
    ['steps', '左侧四步（/ 分隔）', '明确需求/分析问题/提供方案/实际案例'],
    ['stepWord', '步骤前缀', '步骤'],
    ['stepIcons', '步骤图标', '目标/搜索/灵感/案例'],
    ['keys', '右侧四组（标题 说明 / …）', '痛点 用户反馈/数据 增长 32%/方案 三步优化/结果 转化提升'],
    ['keyIcons', '右侧图标', '警告/柱状图/剪贴板/奖杯']
  ],
  // 大椭圆是半屏高的大人像：不加 face（按人脸推近会推得太近）
  cells: [who(oval(72, 66, 78, 128, { face: false }))],
  // 横屏 / 方屏：左边、时间轴和人像之间、右边各插三成多，时间轴和人像（连同压在上面的关键词）往两边拉开
  gx: [
    [0, 0.3],
    [50, 0.4],
    [100, 0.3]
  ],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, GLOW)
    mod(o, 'steps', '左侧时间轴', () => {
      const list = items(t('steps'), 5)
      const ic = icosOf(t('stepIcons'), ['target', 'search', 'bulb', 'folder', 'star'])
      const ink = pcol(o, 'stepInk', '字色', W)
      const word = t('stepWord')
      const ys = list.map((_, i) => Y01[i] ?? Y01[3] + (i - 3) * 35)
      if (ys.length > 1) path(g, [d.p(9.8, ys[0]), d.p(9.8, ys[ys.length - 1])], 'rgba(255,255,255,0.6)', 0.32, kAt(o, 0.1, 0, 0, 0.9), [1.1, 1.3])
      list.forEach((s, i) => {
        const y = ys[i]
        slide(g, kAt(o, 0.2, i, 0.12, 0.5), -d.s(8), 0, () => {
          badge(g, ic[i] ?? 'star', d.x(9.8), d.y(y), 5.6, '#F3F7FD', o.a, 'rgba(160,200,255,0.5)')
          line(g, word ? `${word} ${i + 1}` : String(i + 1), d.x(18.6), d.y(y - 3.6), HEI(4.6, ink, 800, { align: 'left', maxW: d.S * 28, shadow: SH }))
          line(g, s, d.x(18.6), d.y(y + 3.8), HEI(4.6, ink, 600, { align: 'left', maxW: d.S * 28, shadow: SH }))
        })
      })
    })
    mod(o, 'keys', '右侧关键词', () => {
      const ic = icosOf(t('keyIcons'), ['warn', 'bars', 'clip', 'trophy'])
      const ink = pcol(o, 'keyInk', '字色', W)
      items(t('keys'), 4).forEach((s, i) => {
        const y = K01[i]
        const [head, desc] = split2(s)
        popAt(g, kAt(o, 0.4, i, 0.1, 0.5), d.x(89.6), d.y(y + 6), () => {
          tico(g, ic[i] ?? 'star', d.x(89.6), d.y(y), 3.3, ink, { lw: 0.13 })
          line(g, head, d.x(89.6), d.y(y + 7.4), HEI(4.5, ink, 800, { align: 'center', maxW: d.S * 20, shadow: SH }))
          line(g, desc, d.x(89.6), d.y(y + 13), HEI(4.1, ink, 600, { align: 'center', maxW: d.S * 20.5, shadow: SH }))
        })
      })
    })
    mod(o, 'waves', '底部波纹', () => {
      const k = kAt(o, 0.3, 0, 0, 1.2)
      // 宽画面里铺到画面边
      const xl = -d.ox / d.S - 2
      const xr = 100 + d.ox / d.S + 2
        ;['rgba(150,190,255,0.5)', 'rgba(150,190,255,0.32)', 'rgba(200,220,255,0.24)'].forEach((col, j) => {
          const y0 = 141 + j * 4.5
          path(g, bezier(d.p(xl, y0 + 9 - j * 2), d.p(30, y0 - 12), d.p(64, y0 + 16), d.p(xr, y0 - 6 + j * 3)), col, 0.3 - j * 0.04, k)
        })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 02 顶部大素材图 + 右下圆角人像：浅色底，上面一大张圆角素材图，右下一张白边圆角人像压在素材图右下角；
// 左边深蓝粗标题 + 短横线 + 三行圆圈勾选 + 一颗白底描边胶囊
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p35-top-material',
  name: '保湿修护面膜·顶部大素材右下人像',
  theme: 'pale',
  a: '#1A2B57',
  round: 0.05,
  texts: [
    ['t', '标题', '保湿修护面膜'],
    ['checks', '三行勾选（/ 分隔）', '深层补水/修复屏障/温和不刺激'],
    ['pill', '底部胶囊', '适合敏感肌 & 干燥肌']
  ],
  // 人像压在素材图右下角上面：人物格不从整屏缩进来，最后画
  cells: [who(rect(50.6, 73, 46.4, 99, { travel: false, stretch: true, maxA: 0.75 })), rect(3.7, 4.5, 92.6, 74.5, { hold: 'bottle', stretch: true })],
  // 横屏 / 方屏：两边各留一份半，素材图拉成横幅（中间插大头），人像里再插一份变宽、照旧压在素材图右下角
  gx: [
    [0, 0.15],
    [50, 0.57],
    [75, 0.13],
    [100, 0.15]
  ],
  over: (o, t, d) => {
    const { g } = d
    edge(o, d, 1, 'rgba(255,255,255,0.5)', 0.25, cellIn(o, 1), 'rgba(40,70,130,0.16)', 3)
    personEdge(o, d, { col: '#FFFFFF', w: 1.2, shadow: 'rgba(40,70,130,0.3)', blur: 3 })
    heading(o, t, d, 't', '标题', 5.7, 95, 7.4, 900, 0.3, null, 'left', 46)
    rule(o, d, 5.7, 105.2, 12.3, 0.4)
    mod(o, 'checks', '三行勾选', () => {
      const ink = pcol(o, 'checkInk', '字色', '#22305A')
      items(t('checks'), 4).forEach((s, i) => {
        const y = 117 + i * 12.3
        slide(g, kAt(o, 0.45, i, 0.1, 0.5), -d.s(6), 0, () => {
          tico(g, 'check', d.x(8.3), d.y(y), 2.5, o.a, { lw: 0.15 })
          line(g, s, d.x(13.4), d.y(y + 0.2), HEI(4.6, ink, 600, { align: 'left', maxW: d.S * 34 }))
        })
      })
    })
    mod(o, 'pill', '底部胶囊', () => {
      const ink = pcol(o, 'pillInk', '字色', '#22305A')
      rise(g, kAt(o, 0.75, 0, 0, 0.5), () => capsule(g, t('pill'), d.x(26.4), d.y(160.5), 9, 'soft', HEI(4.1, ink, 600), d.S * 45.4, 'rgba(255,255,255,0.92)'))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 03 中心大圆人像 + 四周悬浮拍立得：中间白边圆人像（外面一圈虚线小环），一圈大虚线圆，四角四张微斜的拍立得素材，
// 每张旁边三行白字；几颗小星点
// ═══════════════════════════════════════════════════════════════════
const P03: Array<[number, number, number, TIco]> = [
  [5, 11.4, -8, 'bottle'],
  [65, 13.3, 8, 'drop'],
  [4.5, 107.1, -6, 'smile'],
  [64.5, 109.8, 8, 'sparkle']
]
const L03: Array<[string, string, number, number, 'left' | 'center']> = [
  ['l1', '左上文字', 4.9, 66, 'left'],
  ['l2', '右上文字', 75, 66, 'left'],
  ['l3', '左下文字', 19.5, 156, 'center'],
  ['l4', '右下文字', 79.5, 156, 'center']
]
talk({
  id: 'p35-center-polaroids',
  name: '核心成分·中心圆人像四角拍立得',
  theme: 'marine',
  a: '#FFFFFF',
  round: 0.02,
  texts: [
    ['l1', '左上文字（\\n 换行）', '核心成分\n神经酰胺+\n透明质酸'],
    ['l2', '右上文字（\\n 换行）', '质地轻薄\n快速吸收\n不黏腻'],
    ['l3', '左下文字（\\n 换行）', '使用感受\n清爽保湿\n舒适贴肤'],
    ['l4', '右下文字（\\n 换行）', '效果实拍\n肌肤水润有\n光泽']
  ],
  cells: [
    who(oval(50, 79, 44)),
    ...P03.map(([x, y, r, h]) => rect(x, y, 30, 29, { rotate: r, mat: 'polaroid', matPad: 0.07, matFoot: 2.6, hold: h, holdMat: true }))
  ],
  // 横屏 / 方屏：左右两列拍立得（连同旁边的字）往两边拉开，人像和圆环留在中间
  gx: [
    [0, 0.2],
    [37, 0.3],
    [63, 0.3],
    [100, 0.2]
  ],
  back: (o, d) => {
    mod(o, 'rings', '虚线圆环', () => {
      const k = kAt(o, 0.1, 0, 0, 1)
      const [x, y] = d.p(50, 79)
      dashArc(d.g, x, y, d.S * 40, -Math.PI / 2, Math.PI * 1.5, 'rgba(255,255,255,0.7)', 0.3, [1.4, 1.4], k)
      dashArc(d.g, x, y, d.S * 25.2, -Math.PI / 2, Math.PI * 1.5, 'rgba(255,255,255,0.8)', 0.28, [1, 1.1], k)
      const k2 = kAt(o, 0.6, 0, 0, 0.6)
      sparkle(d.g, d.x(17.6), d.y(87.4), 1.8, 'rgba(255,255,255,0.85)', k2)
      if (k2 > 0) {
        dot(d.g, d.x(88.3), d.y(90.5), 0.9, 'rgba(255,255,255,0.9)', 1.5)
        dot(d.g, d.x(53.7), d.y(119.5), 0.5, 'rgba(255,255,255,0.6)')
      }
    })
  },
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, { col: '#FFFFFF', w: 1, shadow: 'rgba(150,190,255,0.5)', blur: 3 })
    L03.forEach(([key, label, x, y, align], i) =>
      mod(o, key, label, () => {
        rise(g, kAt(o, 0.35, i, 0.1, 0.5), () => block(g, t(key), d.x(x), d.y(y), HEI(4.6, o.a, 700, { align, maxW: d.S * 25, shadow: SH }), 1.66))
      })
    )
  }
})

// ═══════════════════════════════════════════════════════════════════
// 04 左侧软圆角人像 + 右侧曲线关键词流：左上一块大圆弧形人像（白色柔光边），贴着弧边一道细亮线，
// 一条 S 形虚线串起四个白圆图标（深蓝实心图标）+ 白色粗标题 + 一行小字，最下一个亮点
// ═══════════════════════════════════════════════════════════════════
const POLY04: Pt[] = [[0, 0], ...arcPts(0, 52, 54, 76, rad(-43.2), rad(90), 28)]
/** 弧形人像顶点的最右 x（版面单位） */
const R04 = Math.max(...POLY04.map((p) => p[0]))
const D04: Pt[] = [
  [54, 24.6],
  [59, 66.7],
  [49, 105.6],
  [34.5, 141.8]
]
talk({
  id: 'p35-curve-flow',
  name: '精准定位·左软圆人像右曲线关键词',
  theme: 'marine',
  a: '#1E3C70',
  round: 0,
  texts: [
    ['flow', '四条（标题 说明 / …）', '精准定位 解决你的核心问题/高效方法 科学验证，快速见效/实战案例 真实数据，效果可见/持续优化 不断迭代，长期增长'],
    ['icons', '四个图标', '目标/齿轮/搜索/迭代']
  ],
  // 弧形人像贴左边和上边（多边形格，不加 face，圆角 0：画面角上不露底色）
  cells: [who({ x: 0, y: 0, w: 54, h: 128, shape: 'poly', poly: POLY04, face: false, snap: 'l', maxA: 0.75 })],
  // 横屏 / 方屏：弧形人像贴住画面左边撑宽（最宽到高的 0.75）：六成空余记在版面左边界外（人像各顶点都在它右边，弧边整体同比例拉宽、不折）；
  // 亮线和 S 形虚线两头按人像实际的左右边同比例横向落位（跟着弧边走），四个关键词圆（连同右边的字）再右移插在人像右边那道缝的宽（两成），
  // 虚线跟着弯过去；剩下两成留在右边
  gx: [
    [-1, 0.6],
    [60, 0.2],
    [101, 0.2]
  ],
  over: (o, t, d) => {
    const { g } = d
    const pp = cellPoly(o, 0, POLY04.map((p) => d.p(...p)))
    const xl = Math.min(...pp.map((p) => p[0]))
    const xw = Math.max(...pp.map((p) => p[0])) - xl
    const hx = (u: number): number => xl + (u / R04) * xw
    const hp = (u: number, v: number): Pt => [hx(u), d.y(v)]
    // 关键词圆右移 = 插在版面 x 60 那道缝的宽（9:16 = 0）
    const gb = d.x(100) - d.x(R04) - (100 - R04) * d.S
    const kx = (u: number): number => hx(u) + gb
    personEdge(o, d, { col: 'rgba(230,240,255,0.8)', w: 0.5, shadow: 'rgba(170,205,255,0.6)', blur: 5 })
    mod(o, 'rail', '弧边亮线', () => {
      const k = kAt(o, 0.1, 0, 0, 1.1)
      path(g, bezier(hp(43, -1), hp(64, 46), hp(52, 112), hp(31, 166)), 'rgba(220,232,255,0.75)', 0.25, k)
      if (k > 0.9) dot(g, hx(31), d.y(166), 0.9, '#FFFFFF', 2)
    })
    mod(o, 'flow', '曲线关键词', () => {
      const list = items(t('flow'), 4)
      const ic = icosOf(t('icons'), ['target', 'gear', 'search', 'refresh'])
      const ink = pcol(o, 'flowInk', '字色', W)
      const pts: Pt[] = [hp(48, 4), ...D04.slice(0, list.length).map(([x, y]): Pt => [kx(x), d.y(y)]), hp(31, 166)]
      path(g, spline(pts, 14), 'rgba(255,255,255,0.65)', 0.3, kAt(o, 0.15, 0, 0, 1.2), [1, 1.2])
      list.forEach((s, i) => {
        const [x, y] = D04[i]
        const [head, desc] = split2(s)
        const bx = kx(x)
        popAt(g, kAt(o, 0.3, i, 0.14, 0.5), bx, d.y(y), () => {
          badge(g, ic[i] ?? 'star', bx, d.y(y), 6.2, '#F3F7FD', o.a, 'rgba(160,200,255,0.55)')
          line(g, head, bx + d.S * 10, d.y(y - 2.8), HEI(5.2, ink, 800, { align: 'left', maxW: d.S * (87 - x), shadow: SH }))
          line(g, desc, bx + d.S * 10, d.y(y + 4.6), HEI(3.7, rgba(ink, 0.9), 500, { align: 'left', maxW: d.S * (87 - x), shadow: SH }))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 05 圆形人像在上 + 底部三素材卡：左上一个白边大圆人像，右边一个白色对话气泡（尾巴指向人像），左边一段虚线弧；
// 下面三张白卡（上半素材图，下半深蓝粗标题 + 两行字）
// ═══════════════════════════════════════════════════════════════════
const X05 = [2.5, 34.3, 66]
talk({
  id: 'p35-circle-cards3',
  name: '选品思路·上圆人像底部三张素材卡',
  theme: 'marine',
  a: '#14264F',
  round: 0.08,
  texts: [
    ['bubble', '气泡（\\n 换行）', '选品思路\n拆解与实操'],
    ['cards', '三张卡（/ 分隔；\\n 换行：标题、两行说明）', '市场分析\n需求大\n竞争中等/选品标准\n成分安全\n功效明确/平台表现\n月销 10w+\n好评率 98%']
  ],
  cells: [who(oval(42.4, 44, 59)), ...X05.map((x, i) => rect(x + 1.3, 93.3, 27.4, 46, { hold: (['clip', 'leaf', 'bag'] as TIco[])[i] }))],
  back: (o, d) => {
    // 三张白卡垫在素材格下面（上半是素材，下半写字）
    X05.forEach((x, i) => withA(o, cellIn(o, i + 1), () => card(d.g, d.x(x), d.y(92), d.S * 30, d.S * 79, 2.6, 'white', pcol(o, 'cardCol', '卡片颜色', '#F4F7FC'))))
  },
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, { col: '#FFFFFF', w: 1, shadow: 'rgba(150,190,255,0.45)', blur: 3 })
    mod(o, 'arc', '左侧虚线弧', () => {
      const k = kAt(o, 0.3, 0, 0, 0.8)
      const [x, y] = d.p(42.4, 44)
      const R = d.S * 36
      dashArc(g, x, y, R, rad(120), rad(200), 'rgba(200,220,255,0.75)', 0.28, [1, 1.2], k)
      if (k > 0.9) dot(g, x + Math.cos(rad(120)) * R, y + Math.sin(rad(120)) * R, 0.8, '#FFFFFF', 1.5)
    })
    mod(o, 'bubble', '对话气泡', () => {
      popAt(g, kAt(o, 0.5, 0, 0, 0.5), d.x(66), d.y(58), () => {
        bubble(g, d.x(65), d.y(34), d.S * 31, d.S * 24, 4, pcol(o, 'bubbleCol', '气泡颜色', '#FFFFFF'), { tail: 'bl', at: 0.14, tw: 3.4, th: 3.6, shadow: 'rgba(0,0,0,0.28)' })
        block(g, t('bubble'), d.x(80.5), d.y(46), HEI(4.6, o.a, 800, { align: 'center', maxW: d.S * 28 }), 1.55)
      })
    })
    // 卡片下半的字跟着格子走（不做元件）
    items(t('cards'), 3).forEach((s, i) => {
      const x = X05[i] + 15
      const rows = s.split('\n')
      withA(o, cellIn(o, i + 1), () => {
        line(g, rows[0] ?? '', d.x(x), d.y(148.5), HEI(4.8, o.a, 900, { align: 'center', maxW: d.S * 27 }))
        rows.slice(1, 3).forEach((r, j) => line(g, r, d.x(x), d.y(156.8 + j * 7.4), HEI(4.2, '#2B3A63', 600, { align: 'center', maxW: d.S * 27 })))
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 06 圆角矩形人像居中 + 叠加透明关键词面板：几层微斜的浅色磨砂面板叠在一起，左边一张竖长人像（下沿淡进面板），
// 右上深蓝粗问句 + 短横线，三张半透明白卡（深蓝线稿图标 + 粗标题 + 一行小字）
// ═══════════════════════════════════════════════════════════════════
const Y06 = [64, 101, 138]
/** 一层磨砂面板：中心 (cx, cy)、宽高（单位）、转 deg 度（左右两条边各自按插缝落位，横屏 / 方屏跟着变宽） */
function glass(d: D, cx: number, cy: number, w: number, h: number, deg: number, fill: string): void {
  const c = d.g.c
  const x0 = d.x(cx - w / 2)
  const pw = d.x(cx + w / 2) - x0
  c.save()
  c.translate(x0 + pw / 2, d.y(cy))
  c.rotate(rad(deg))
  c.beginPath()
  rrSub(c, -pw / 2, (-d.S * h) / 2, pw, d.S * h, d.s(4))
  c.shadowColor = 'rgba(8,24,60,0.25)'
  c.shadowBlur = d.s(3)
  c.fillStyle = fill
  c.fill()
  c.shadowColor = 'transparent'
  c.lineWidth = Math.max(1, d.s(0.25))
  c.strokeStyle = 'rgba(255,255,255,0.75)'
  c.stroke()
  c.restore()
}
talk({
  id: 'p35-glass-panels',
  name: '为什么选择它·圆角人像透明关键词面板',
  theme: 'marine',
  a: '#1B2A55',
  round: 0.06,
  texts: [
    ['t', '问句', '为什么选择它？'],
    ['rows', '三行（标题 说明 / …）', '高性价比 效果好，价格亲民/成分安全 多重认证，放心使用/用户口碑 真实好评，值得信赖'],
    ['icons', '三个图标', '地球/盾牌/购物车']
  ],
  cells: [who(rect(4.3, 14, 40.7, 131, { face: false, fade: 'bottom', stretch: true, maxA: 0.75 }))],
  // 横屏 / 方屏：两边各留一份多，人像里、透明卡里（字右边）各插一份，面板跟着变宽
  gx: [
    [0, 0.13],
    [25, 0.27],
    [75, 0.47],
    [100, 0.13]
  ],
  back: (o, d) => {
    mod(o, 'panels', '磨砂面板', () => {
      withA(o, kAt(o, 0, 0, 0, 0.6), () => {
        glass(d, 50, 86, 92, 160, -3, pcol(o, 'panelCol', '面板颜色', 'rgba(222,231,246,0.9)'))
        glass(d, 53, 90, 86, 168, 2.4, 'rgba(236,242,252,0.5)')
        glass(d, 70, 98, 56, 140, -1.2, 'rgba(244,248,254,0.45)')
      })
    })
  },
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, { col: 'rgba(255,255,255,0.7)', w: 0.4 })
    heading(o, t, d, 't', '问句', 52, 20.4, 6, 900, 0.3, null, 'left', 46)
    rule(o, d, 52, 29.3, 12.5, 0.4)
    mod(o, 'rows', '三张透明卡', () => {
      const ic = icosOf(t('icons'), ['globe', 'shield', 'cart'])
      items(t('rows'), 4).forEach((s, i) => {
        const cy = Y06[i] ?? Y06[2] + (i - 2) * 37
        const [head, desc] = split2(s)
        slide(g, kAt(o, 0.35, i, 0.12, 0.5), d.s(8), 0, () => {
          card(g, d.x(44.5), d.y(cy - 14), d.x(96) - d.x(44.5), d.S * 28, 3, 'soft', pcol(o, 'rowCol', '卡片颜色', 'rgba(255,255,255,0.62)'), 'rgba(255,255,255,0.95)')
          tico(g, ic[i] ?? 'star', d.x(53.8), d.y(cy), 3.8, o.a, { lw: 0.12 })
          line(g, head, d.x(62.5), d.y(cy - 3.6), HEI(4.8, o.a, 800, { align: 'left', maxW: d.S * 32 }))
          line(g, desc, d.x(62.5), d.y(cy + 4), HEI(3.5, '#33416A', 500, { align: 'left', maxW: d.S * 32 }))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 07 右侧椭圆人像 + 左侧堆叠素材与关键词：右边一个白边椭圆人像（右边贴画面边），左边四行（白边小方素材 + 白色粗标题 + 一行小字），
// 行间虚线分隔
// ═══════════════════════════════════════════════════════════════════
const Y07 = [21.8, 62.2, 103, 142.7]
talk({
  id: 'p35-right-oval-stack',
  name: '热门成分·右椭圆人像左堆叠素材',
  theme: 'marine',
  // 四张卡一列，横屏分栏只会把最后一张单独拆出去；横屏 / 方屏改成左边一列和椭圆人像往两边拉开
  cuts: false,
  gx: [
    [0, 0.3],
    [57, 0.4],
    [100, 0.3]
  ],
  a: '#FFFFFF',
  round: 0.14,
  texts: [['rows', '四行（标题 说明，| 分隔）', '热门成分 玻尿酸 + 积雪苷|适用场景 日常保湿 & 换季修护|用户评价 吸收快，皮肤变水|推荐指数 4.9/5（来自真实反馈）']],
  cells: [who(oval(78, 59.4, 44, 97.6, { face: false })), ...Y07.map((y, i) => rect(4.3, y - 11, 19.5, 22, { hold: (['bottle', 'layers', 'drop', 'gem'] as TIco[])[i] }))],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, { col: '#FFFFFF', w: 0.9, shadow: 'rgba(150,190,255,0.55)', blur: 3.5 })
    for (let i = 1; i <= 4; i += 1) edge(o, d, i, 'rgba(255,255,255,0.95)', 0.35, cellIn(o, i), 'rgba(0,10,40,0.3)', 2)
    mod(o, 'rules', '虚线分隔', () => {
      const k = kAt(o, 0.2, 0, 0, 0.8)
        ;[42.2, 83, 123.3].forEach((y) => path(g, [d.p(4.3, y), d.p(55, y)], 'rgba(255,255,255,0.4)', 0.22, k, [0.9, 0.9]))
    })
    // 每行的字跟着左边的素材格走（不做元件）
    items(t('rows'), 4).forEach((s, i) => {
      const y = Y07[i]
      const [head, desc] = split2(s)
      // 椭圆人像下沿（y ≈ 108）以下的行不挨着人像，可以写宽
      const mw = y > 112 ? 66 : 33
      withA(o, cellIn(o, i + 1), () => {
        line(g, head, d.x(26.4), d.y(y - 3.4), HEI(5.1, o.a, 800, { align: 'left', maxW: d.S * mw, shadow: SH }))
        line(g, desc, d.x(26.4), d.y(y + 4.5), HEI(4, rgba(o.a, 0.92), 500, { align: 'left', maxW: d.S * mw, shadow: SH }))
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 08 软圆形人像 + 边角装饰素材框：中间白边圆人像（外面一圈淡细环），四角四张微斜的拍立得（下边白边写深蓝粗字），
// 几枝白色线稿小叶子
// ═══════════════════════════════════════════════════════════════════
const P08: Array<[number, number, number, TIco]> = [
  [4, 14.6, -6, 'drop'],
  [67, 15.3, 6, 'leaf'],
  [5, 116.3, -5, 'drop'],
  [65, 117.8, 6, 'smile']
]
/** 一枝线稿小叶子：(x, y) 是枝条中点，s 大小（单位），rot 弧度 */
function sprig(g: G, x: number, y: number, s: number, rot: number, col: string, k = 1): void {
  if (k <= 0) return
  const c = g.c
  const u = g.u * s
  c.save()
  c.globalAlpha *= Math.min(1, k * 1.5)
  c.translate(x, y)
  c.rotate(rot)
  c.strokeStyle = col
  c.fillStyle = rgba(col, 0.22)
  c.lineWidth = Math.max(1, 0.05 * u)
  c.lineCap = 'round'
  c.beginPath()
  c.moveTo(0, u)
  c.quadraticCurveTo(-0.2 * u, 0, 0.14 * u, -u)
  c.stroke()
  for (let i = 0; i < 5; i += 1) {
    const f = 0.12 + i * 0.19
    const side = i % 2 ? 1 : -1
    c.save()
    c.translate(-0.05 * u * (1 - f), u - 2 * u * f)
    c.rotate(side * (0.75 + f * 0.25) - 0.15)
    c.beginPath()
    c.ellipse(side * 0.26 * u, 0, 0.27 * u, 0.1 * u, 0, 0, Math.PI * 2)
    c.fill()
    c.stroke()
    c.restore()
  }
  c.restore()
}
talk({
  id: 'p35-polaroid-labels',
  name: '保湿力·圆人像四角拍立得标签',
  theme: 'marine',
  a: '#1B2A55',
  round: 0.02,
  texts: [['labels', '四张拍立得的字（/ 分隔）', '保湿力/修护力/吸收力/舒适度']],
  cells: [
    who(oval(50, 79, 57)),
    ...P08.map(([x, y, r, h]) => rect(x, y, 28, 27, { rotate: r, mat: 'polaroid', matPad: 0.06, matFoot: 6.2, hold: h, holdMat: true }))
  ],
  over: (o, t, d) => {
    const { g } = d
    mod(o, 'halo', '外圈细环', () => {
      const k = kAt(o, 0.4, 0, 0, 0.8)
      const [x, y] = d.p(50, 79)
      dashArc(g, x, y, d.S * 31, -Math.PI / 2, Math.PI * 1.5, 'rgba(200,220,255,0.35)', 0.35, null, k)
    })
    personEdge(o, d, { col: '#FFFFFF', w: 1.1, shadow: 'rgba(150,190,255,0.5)', blur: 3 })
    // 拍立得下边的字跟着格子转、跟着格子淡入
    items(t('labels'), 4).forEach((s, i) => footLabel(o, d, i + 1, s, HEI(4.8, o.a, 800)))
    const leaf = 'rgba(255,255,255,0.85)'
    mod(o, 'sprigsA', '叶子（右上）', () => {
      sprig(g, d.x(39.8), d.y(19.7), 6, 0.5, leaf, kAt(o, 0.5, 0, 0, 0.5))
      sprig(g, d.x(87.8), d.y(92), 8.4, 0.25, leaf, kAt(o, 0.55, 0, 0, 0.5))
    })
    mod(o, 'sprigsB', '叶子（左下）', () => {
      sprig(g, d.x(8.6), d.y(92), 8.4, -0.25, leaf, kAt(o, 0.6, 0, 0, 0.5))
      sprig(g, d.x(38.8), d.y(144), 6.6, 0.45, leaf, kAt(o, 0.65, 0, 0, 0.5))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 09 圆角矩形人像占满底部 + 顶部关键词云：下面一张大圆角人像，上面一团大小不一的白字（中间一个特大粗字）
// ═══════════════════════════════════════════════════════════════════
/** 关键词云的位置：x, y, 字号, 透明度 */
const C09: Array<[number, number, number, number]> = [
  [17.2, 16.3, 6, 1],
  [39, 15, 6, 1],
  [61, 15.8, 6, 1],
  [80.5, 20.5, 5.4, 0.92],
  [12.7, 29.6, 4.4, 0.85],
  [83, 35.6, 6, 1],
  [12.7, 44.8, 5.4, 0.9],
  [83, 48.7, 5.4, 0.95],
  [23.4, 59.4, 5.4, 1],
  [50.8, 59.4, 4.8, 0.9],
  [75.2, 62, 6, 1]
]
talk({
  id: 'p35-keyword-cloud',
  name: '保湿修护·底部大人像顶部关键词云',
  theme: 'marine',
  a: '#FFFFFF',
  round: 0.04,
  texts: [
    ['main', '中间大字', '保湿修护'],
    ['words', '周围的词（/ 分隔，最多 11 个）', '温和/敏感肌/补水/不黏腻/舒缓/清爽/细腻/好吸收/成分安全/无香精/口碑好']
  ],
  // 大人像：不加 face（按人脸推近会推得太近）
  cells: [who(rect(4.3, 72, 90.7, 102, { face: false }))],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, { col: 'rgba(255,255,255,0.55)', w: 0.4 })
    mod(o, 'cloud', '关键词云', () => {
      items(t('words'), C09.length).forEach((s, i) => {
        const [x, y, size, al] = C09[i]
        const bob = o.thumb ? 0 : Math.sin(o.t * 1.1 + i * 1.9) * 0.6
        popAt(g, kAt(o, 0.3, i, 0.06, 0.45), d.x(x), d.y(y), () => line(g, s, d.x(x), d.y(y + bob), HEI(size * 1.1, rgba(o.a, al), 700, { align: 'center', shadow: SH })))
      })
    })
    mod(o, 'main', '中间大字', () => {
      popAt(g, kAt(o, 0.15, 0, 0, 0.6), d.x(47.8), d.y(38.2), () =>
        line(g, t('main'), d.x(47.8), d.y(38.2), HEI(12.2, o.a, 900, { align: 'center', maxW: d.S * 50, shadow: SH, ls: 0.02 }))
      )
    })
  }
})
