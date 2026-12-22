/**
 * 排版 · 口播出镜 9:16 深蓝十二款（「排版参考1/排版/wsFJk.jpg」12 款 9:16 口播短视频模板：墨蓝底 + 白字 + 亮蓝点缀，效率主题）：
 * 居中人物 + 浮动椭圆关键词、人物左侧 + 右侧时间轴、全屏人物 + 底部白色标题卡、人物左上 + 大段引用、斜切分屏（人物 + 素材）、
 * 人物 + 底部三张浅色卡、大数字悬浮、人物 + 侧边进度勾选 + 小贴士、画中画（小圆人物 + 大素材）、人物 + 聊天评论、
 * 极简大字 + 小头像、结束页（点赞评论关注）。
 * 每张卡左上的蓝底编号 + 标题（「1 居中人物 + 浮动关键词气泡」）和图集大标题是标注，不做进画面。
 *
 * 量法：参考卡放大 2 倍裁图（_tmp_pb/p37/cNN.png，卡宽 ≈ 504 像素 = 100 单位，卡顶 ≈ 58 像素的编号条不算）。
 * 参考卡接近方形，人物多半就是口播画面本身（人物身后的墨蓝就是画面背景）：整屏人物用 host()，左半屏人物用竖条格（右边淡进底色），
 * 装饰按 9:16 画面重新排开（人物的头大约在画面 1/3 高处，装饰跟着人物的位置走）。版面坐标见 elsTalk.ts。
 */
import { TAU, rgba, rrSub } from '../stickerPack/kit'
import { type G, type Pt, FONT, line, textW } from './els'
import {
  type D,
  type O,
  type T,
  type TCell,
  DH,
  HEI,
  block,
  bubble,
  card,
  dot,
  host,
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
  spline,
  talk,
  tico,
  veil,
  who
} from './elsTalk'

const W = '#FFFFFF'
const NAVY = '#14224D'
const SH = 'rgba(0,0,0,0.42)'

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
  lh = 1.35,
  shadow = SH
): void {
  mod(o, key, label, () => {
    const col = ink === null ? o.a : pcol(o, `${key}Ink`, '字色', ink)
    const ts = HEI(size, col, weight, { align, maxW: d.S * maxW, ...(shadow ? { shadow } : {}) })
    rise(d.g, kAt(o, delay, 0, 0, 0.55), () => block(d.g, t(key), d.x(x), d.y(y), ts, lh))
  })
}

/** 一条文案「标题 说明」按第一个空格拆开 */
function split2(s: string): [string, string] {
  const i = s.search(/\s/)
  return i > 0 ? [s.slice(0, i), s.slice(i + 1).trim()] : [s, '']
}

/**
 * 左半屏人物格：上下贴画面边、右边淡进底色，不加 face（格子是整屏高，按人脸推近会推得太近）。
 * 横屏 / 方屏里左边贴住画面左边、跟着 gx 插的缝撑宽（最宽到高的 0.75，不然只剩胸口），右边的装饰挪到人物右边的空里
 */
const halfLeft = (w: number): TCell => who(rect(0, 0, w, DH, { fade: 'right', face: false, snap: 'l', maxA: 0.75 }))

/** 发光小圆点：外圈主色光晕 + 白芯 */
function glowDot(g: G, x: number, y: number, r: number, col: string): void {
  dot(g, x, y, r, col, r * 2.2)
  dot(g, x, y, r * 0.45, '#FFFFFF')
}

// ═══════════════════════════════════════════════════════════════════
// 01 居中人物 + 浮动关键词气泡：整屏口播，五个发光边的深色椭圆（白字），一条虚线绕着人物把它们串起来（头顶那段不画，免得横过脸）
// ═══════════════════════════════════════════════════════════════════
/** 椭圆中心 x, y、宽 */
const B01: Array<[number, number, number]> = [
  [19.5, 40, 29],
  [83.5, 44, 28],
  [14, 88, 27],
  [83.5, 94, 31],
  [52.6, 134, 31]
]
/** 虚线经过的点：高效率 → 可执行 → 工具推荐 → 案例拆解 → 方法论 */
const R01: Pt[] = [
  [19, 40],
  [8, 63],
  [13, 88],
  [27, 118],
  [52.6, 134],
  [76, 121],
  [84, 94],
  [90, 68],
  [84, 44]
]
/** 发光边椭圆（深色半透明底 + 亮边 + 上半一抹高光） */
function glowOval(g: G, x: number, y: number, w: number, h: number, fill: string, rim: string): void {
  const c = g.c
  c.save()
  c.beginPath()
  c.ellipse(x, y, w / 2, h / 2, 0, 0, TAU)
  c.fillStyle = fill
  c.fill()
  c.shadowColor = rim
  c.shadowBlur = 3 * g.u
  c.lineWidth = Math.max(1, 0.35 * g.u)
  c.strokeStyle = rgba(rim, 0.95)
  c.stroke()
  c.shadowColor = 'transparent'
  c.beginPath()
  c.ellipse(x, y - h * 0.18, w * 0.38, h * 0.22, 0, 0, TAU)
  const lg = c.createLinearGradient(0, y - h * 0.4, 0, y)
  lg.addColorStop(0, 'rgba(255,255,255,0.22)')
  lg.addColorStop(1, 'rgba(255,255,255,0)')
  c.fillStyle = lg
  c.fill()
  c.restore()
}
talk({
  id: 'p37-host-ovals',
  name: '高效率·居中人物浮动椭圆关键词',
  theme: 'ink',
  a: '#9CC2FF',
  texts: [['words', '五个椭圆（/ 分隔：左上 / 右上 / 左中 / 右中 / 下）', '高效率/方法论/可执行/案例拆解/工具推荐']],
  cells: [host()],
  over: (o, t, d) => {
    const { g } = d
    mod(o, 'ring', '虚线连线', () => {
      path(g, spline(R01.map(([x, y]) => d.p(x, y)), 10), rgba(o.a, 0.75), 0.3, kAt(o, 0.1, 0, 0, 1.2), [1.1, 1.1])
    })
    mod(o, 'ovals', '椭圆关键词', () => {
      const ink = pcol(o, 'ovalInk', '字色', W)
      const fill = pcol(o, 'ovalCol', '椭圆颜色', 'rgba(22,44,86,0.62)')
      items(t('words'), 5).forEach((s, i) => {
        const [x, y, w] = B01[i]
        const bob = o.thumb ? 0 : Math.sin(o.t * 1.2 + i * 1.5) * 0.8
        popAt(g, kAt(o, 0.2, i, 0.12, 0.5), d.x(x), d.y(y + bob), () => {
          glowOval(g, d.x(x), d.y(y + bob), d.S * w, d.S * 17.5, fill, o.a)
          line(g, s, d.x(x), d.y(y + bob + 0.2), HEI(6, ink, 800, { align: 'center', maxW: d.S * (w - 5), shadow: SH }))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 02 人物左侧 + 右侧时间轴：左半屏人物（右边淡进底色），右边一根细竖线，五颗发光蓝点，「01 发现问题」白色粗字
// ═══════════════════════════════════════════════════════════════════
const Y02 = [30, 58, 86, 114, 142]
talk({
  id: 'p37-left-timeline',
  name: '发现问题·人物左侧五步时间轴',
  theme: 'ink',
  a: '#5B95F5',
  round: 0,
  texts: [['steps', '五步（/ 分隔）', '发现问题/分析原因/解决方案/落地执行/效果复盘']],
  cells: [halfLeft(60)],
  // 横屏 / 方屏多出来的宽：大半插在人物和时间轴之间（时间轴落在人物右边那块空的正中），右边留一点
  gx: [
    [45, 2.3],
    [100, 1]
  ],
  over: (o, t, d) => {
    const { g } = d
    mod(o, 'timeline', '竖向时间轴', () => {
      const list = items(t('steps'), 6)
      const ink = pcol(o, 'stepInk', '字色', W)
      const ys = list.map((_, i) => Y02[i] ?? Y02[4] + (i - 4) * 28)
      path(g, [d.p(57, ys[0] - 3), d.p(57, ys[ys.length - 1] + 3)], 'rgba(205,220,245,0.75)', 0.3, kAt(o, 0.1, 0, 0, 0.9))
      list.forEach((s, i) => {
        const y = ys[i]
        slide(g, kAt(o, 0.25, i, 0.1, 0.5), d.s(8), 0, () => {
          glowDot(g, d.x(57), d.y(y), 1.6, o.a)
          line(g, String(i + 1).padStart(2, '0'), d.x(61.5), d.y(y + 0.2), { size: 5.4, family: FONT.en, weight: 700, color: ink, align: 'left', shadow: SH })
          line(g, s, d.x(70), d.y(y + 0.2), HEI(5.4, ink, 800, { align: 'left', maxW: d.S * 27, shadow: SH }))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 03 全屏人物 + 底部标题卡：整屏口播，下面一张白色圆角卡（黑色特大粗字 + 蓝色一行字 + 蓝色短横线）
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p37-title-card',
  name: '3个步骤·全屏人物白色标题卡',
  theme: 'ink',
  a: '#2B5FD9',
  texts: [
    ['t', '大字', '3 个步骤'],
    ['sub', '小字', '搞定复杂问题']
  ],
  cells: [host()],
  over: (o, t, d) => {
    const { g } = d
    mod(o, 'card', '白色标题卡', () => {
      rise(g, kAt(o, 0.1, 0, 0, 0.55), () => card(g, d.x(3), d.y(127), d.S * 94, d.S * 43, 3.5, 'white', pcol(o, 'cardCol', '卡片颜色', '#F5F7FB')), 6)
    })
    heading(o, t, d, 't', '大字', 50, 141, 12, 900, 0.25, '#111827', 'center', 86, 1.35, '')
    heading(o, t, d, 'sub', '小字', 50, 155.5, 6.3, 700, 0.38, null, 'center', 86, 1.35, '')
    mod(o, 'rule', '短横线', () => {
      const k = kAt(o, 0.5, 0, 0, 0.5)
      if (k <= 0) return
      const c = g.c
      c.save()
      c.beginPath()
      rrSub(c, d.x(50 - 6.5 * k), d.y(162.4), d.S * 13 * k, d.s(0.9), d.s(0.45))
      c.fillStyle = o.a
      c.fill()
      c.restore()
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 04 人物左上 + 大段引用文案：左上一截人物（下沿淡进底色），下面三行右对齐的白色粗字，蓝色大引号
// ═══════════════════════════════════════════════════════════════════
const Y04 = [112, 126.5, 141]
talk({
  id: 'p37-quote',
  name: '真正的成长·人物左上大段引用',
  theme: 'ink',
  a: '#5B95F5',
  round: 0,
  texts: [['q', '引用（\\n 换行，不用写引号）', '真正的成长，\n不是一蹴而就，\n而是持续的微小进步。']],
  cells: [who(rect(0, 0, 52, 104, { fade: 'bottom', face: false }))],
  // 横屏 / 方屏：人物和下面的引用拆成左右两栏（字离人物下沿太近，自动找缝会把字粘在人物上）
  cuts: [106],
  over: (o, t, d) => {
    const { g } = d
    mod(o, 'quote', '引用文案', () => {
      const ink = pcol(o, 'quoteInk', '字色', W)
      const rows = t('q').split('\n').slice(0, 4)
      const ts = HEI(8.6, ink, 900, { align: 'right', maxW: d.S * 88, shadow: SH })
      const qt = { size: 9.5, family: FONT.black, weight: 900, color: o.a, align: 'left' as const }
      rows.forEach((r, i) => {
        const y = Y04[i] ?? Y04[2] + (i - 2) * 14.5
        slide(g, kAt(o, 0.2, i, 0.14, 0.55), d.s(10), 0, () => {
          line(g, r, d.x(91), d.y(y), ts)
          // 第一行前面开引号，最后一行后面收引号（主色）
          if (i === 0) line(g, '“', d.x(91) - Math.min(d.S * 88, textW(g, r, ts)) - d.s(5.2), d.y(y + 1), qt)
          if (i === rows.length - 1) line(g, '”', d.x(91.6), d.y(y + 1), qt)
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 05 斜切分屏（人物 + 素材）：左边人物，右边一块斜切的素材（左边一道白色斜线）
// ═══════════════════════════════════════════════════════════════════
const S05: [Pt, Pt] = [
  [52, 0],
  [32, DH]
]
talk({
  id: 'p37-slant-split',
  name: '斜切分屏·人物加斜切素材',
  theme: 'ink',
  a: '#FFFFFF',
  round: 0,
  texts: [],
  // 横屏 / 方屏：人物贴住画面左边撑宽（最宽到高的 0.8，斜线顶端始终压在人物上），素材铺到画面右边；
  // 多出来的宽一份插在人物里（斜线左边）、两份插在素材里，斜线落在画面四成多的地方
  cells: [
    who(rect(0, 0, 58, DH, { face: false, snap: 'l', maxA: 0.8 })),
    { x: 32, y: 0, w: 68, h: DH, shape: 'poly', poly: [S05[0], [100, 0], [100, DH], S05[1]], hold: 'doc' }
  ],
  gx: [
    [30, 0.37],
    [60, 0.63]
  ],
  over: (o, _t, d) => {
    mod(o, 'cut', '白色斜线', () => {
      const k = kAt(o, 0.2, 0, 0, 0.7)
      path(d.g, [d.p(...S05[0]), d.p(...S05[1])], 'rgba(0,0,0,0.25)', 1.4, k)
      path(d.g, [d.p(...S05[0]), d.p(...S05[1])], o.a, 0.55, k)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 06 人物 + 横向素材卡片：整屏口播，下面三张浅色卡（深蓝粗标题、蓝色图标、深蓝一行字）
// ═══════════════════════════════════════════════════════════════════
const X06: Array<[number, number]> = [
  [3, 29],
  [34.5, 29],
  [66, 29]
]
talk({
  id: 'p37-cards3',
  name: '思维导图·人物底部三张浅色卡',
  theme: 'ink',
  a: '#2F64D8',
  texts: [
    ['cards', '三张卡（标题 说明 / …）', '思维导图 梳理思路/数据图表 支持结论/案例模板 直接套用'],
    ['icons', '三个图标', '思维导图/柱状图/文档']
  ],
  cells: [host()],
  over: (o, t, d) => {
    const { g } = d
    mod(o, 'cards', '三张浅色卡', () => {
      const ic = icosOf(t('icons'), ['mind', 'bars', 'doc'])
      const fill = pcol(o, 'cardCol', '卡片颜色', 'rgba(240,245,253,0.96)')
      const ink = pcol(o, 'cardInk', '字色', NAVY)
      items(t('cards'), 3).forEach((s, i) => {
        const [x, w] = X06[i]
        const cx = x + w / 2
        const [head, desc] = split2(s)
        rise(g, kAt(o, 0.2, i, 0.12, 0.5), () => {
          card(g, d.x(x), d.y(128), d.S * w, d.S * 42, 3, 'white', fill)
          line(g, head, d.x(cx), d.y(135.8), HEI(4.7, ink, 800, { align: 'center', maxW: d.S * (w - 3) }))
          tico(g, ic[i] ?? 'star', d.x(cx), d.y(149.5), 6, o.a, { lw: 0.2 })
          line(g, desc, d.x(cx), d.y(163), HEI(4.6, ink, 700, { align: 'center', maxW: d.S * (w - 3) }))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 07 大数字要点悬浮：整屏口播，四角四个立体蓝色大数字（01–04）+ 白色粗字
// ═══════════════════════════════════════════════════════════════════
const N07: Pt[] = [
  [17, 44],
  [83, 49],
  [15, 104],
  [83, 109]
]
/** 立体大数字：下面几层深色往右下错开当厚度，正面上浅下深的渐变 + 一圈光 */
function num3d(g: G, s: string, x: number, y: number, size: number, top: string, bottom: string, depth: string): void {
  const c = g.c
  const px = size * g.u
  c.save()
  c.font = `900 ${px}px ${FONT.black}`
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  for (let i = 6; i >= 1; i -= 1) {
    c.fillStyle = depth
    c.fillText(s, x + i * px * 0.012, y + i * px * 0.016)
  }
  const lg = c.createLinearGradient(0, y - px * 0.42, 0, y + px * 0.42)
  lg.addColorStop(0, top)
  lg.addColorStop(1, bottom)
  c.shadowColor = rgba(bottom, 0.65)
  c.shadowBlur = px * 0.22
  c.fillStyle = lg
  c.fillText(s, x, y)
  c.restore()
}
talk({
  id: 'p37-big-numbers',
  name: '四个要点·大数字立体悬浮',
  theme: 'ink',
  a: '#3D7BF0',
  texts: [['points', '四个要点（/ 分隔：左上 / 右上 / 左下 / 右下）', '明确目标/拆解问题/执行优化/复盘迭代']],
  cells: [host()],
  over: (o, t, d) => {
    const { g } = d
    mod(o, 'nums', '立体大数字', () => {
      const ink = pcol(o, 'pointInk', '字色', W)
      const top = pcol(o, 'numTop', '数字颜色（上）', '#8DBBFF')
      items(t('points'), 4).forEach((s, i) => {
        const [x, y] = N07[i]
        popAt(g, kAt(o, 0.15, i, 0.12, 0.55), d.x(x), d.y(y), () => {
          num3d(g, String(i + 1).padStart(2, '0'), d.x(x), d.y(y), 22, top, o.a, '#18339A')
          line(g, s, d.x(x), d.y(y + 17.5), HEI(6.2, ink, 800, { align: 'center', maxW: d.S * 32, shadow: SH }))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 08 人物居中 + 侧边进度条 + 提示：左半屏人物，右边一根细竖线串四个蓝色勾选圆 + 「准备 10%」，下面一张浅蓝小贴士卡（灯泡）
// ═══════════════════════════════════════════════════════════════════
const Y08 = [30, 52, 74, 96]
talk({
  id: 'p37-progress-tip',
  name: '准备10%·侧边进度勾选小贴士',
  theme: 'ink',
  a: '#3D7BF0',
  round: 0,
  texts: [
    ['rows', '四行（名称 进度 / …）', '准备 10%/分析 30%/执行 60%/复盘 100%'],
    ['tipT', '小贴士标题', '小贴士'],
    ['tip', '小贴士（\\n 换行）', '每一步都记录，\n才能持续改进。']
  ],
  cells: [halfLeft(52)],
  gx: [
    [40, 2.5],
    [100, 1]
  ],
  over: (o, t, d) => {
    const { g } = d
    mod(o, 'checks', '进度勾选', () => {
      const ink = pcol(o, 'rowInk', '字色', W)
      const list = items(t('rows'), 5)
      const ys = list.map((_, i) => Y08[i] ?? Y08[3] + (i - 3) * 22)
      path(g, [d.p(52.5, ys[0] - 6), d.p(52.5, ys[ys.length - 1] + 4)], 'rgba(205,220,245,0.6)', 0.28, kAt(o, 0.1, 0, 0, 0.8))
      list.forEach((s, i) => {
        const y = ys[i]
        const [name, pct] = split2(s)
        slide(g, kAt(o, 0.25, i, 0.12, 0.5), d.s(8), 0, () => {
          dot(g, d.x(52.5), d.y(y), 3.1, o.a, 2.4)
          tico(g, 'check', d.x(52.5), d.y(y), 2.1, W, { lw: 0.2 })
          line(g, name, d.x(58.5), d.y(y + 0.2), HEI(5.4, ink, 800, { align: 'left', maxW: d.S * 16, shadow: SH }))
          line(g, pct, d.x(74), d.y(y + 0.2), { size: 5.4, family: FONT.en, weight: 600, color: ink, align: 'left', shadow: SH })
        })
      })
    })
    mod(o, 'tip', '小贴士卡', () => {
      const ink = pcol(o, 'tipInk', '字色', '#1C2E63')
      rise(g, kAt(o, 0.7, 0, 0, 0.5), () => {
        card(g, d.x(46), d.y(112), d.S * 48, d.S * 38, 3, 'white', pcol(o, 'tipCol', '卡片颜色', '#DCE7F7'))
        line(g, t('tipT'), d.x(50), d.y(120.8), HEI(5.6, ink, 800, { align: 'left', maxW: d.S * 30 }))
        block(g, t('tip'), d.x(50), d.y(137.2), HEI(4.7, ink, 600, { align: 'left', maxW: d.S * 32 }), 1.55)
        tico(g, 'bulb', d.x(87), d.y(137), 4.2, ink, { lw: 0.12 })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 09 画中画（小人物 + 全背景素材）：一大张圆角素材铺在中间，左下一个白边小圆人像压在上面，右边一张白色执行清单（四个勾选框）
// ═══════════════════════════════════════════════════════════════════
/** 勾选框：圆角小方框 + 对勾 */
function checkBox(g: G, x: number, y: number, r: number, col: string): void {
  const c = g.c
  const R = r * g.u
  c.save()
  c.strokeStyle = col
  c.lineWidth = Math.max(1, R * 0.16)
  c.lineJoin = 'round'
  c.lineCap = 'round'
  c.beginPath()
  rrSub(c, x - R, y - R, R * 2, R * 2, R * 0.3)
  c.stroke()
  c.beginPath()
  c.moveTo(x - R * 0.5, y + R * 0.02)
  c.lineTo(x - R * 0.1, y + R * 0.42)
  c.lineTo(x + R * 0.58, y - R * 0.45)
  c.stroke()
  c.restore()
}
talk({
  id: 'p37-pip-checklist',
  name: '执行清单·小圆人物大素材画中画',
  theme: 'ink',
  a: '#1C2E63',
  round: 0.04,
  texts: [
    ['listT', '清单标题', '执行清单'],
    ['list', '清单（/ 分隔）', '步骤拆解/资源准备/时间规划/效果跟踪']
  ],
  // 小圆人像压在大素材上面：人物格不从整屏缩进来，最后画
  cells: [who(oval(24, 128, 42, 42, { travel: false })), rect(3, 8, 94, 157, { hold: 'doc', stretch: true })],
  // 横屏 / 方屏：大素材两头各留一份、中间（小圆人像和清单之间）插大头，素材拉成横版，小圆人像在左下、清单靠右
  gx: [
    [0, 0.12],
    [40, 0.76],
    [100, 0.12]
  ],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, { col: '#FFFFFF', w: 1.3, shadow: 'rgba(0,0,0,0.35)', blur: 3 })
    mod(o, 'list', '执行清单', () => {
      const list = items(t('list'), 5)
      const h = 24 + list.length * 13
      rise(g, kAt(o, 0.5, 0, 0, 0.5), () => {
        card(g, d.x(57), d.y(64), d.S * 37, d.S * h, 3, 'white', pcol(o, 'listCol', '卡片颜色', 'rgba(250,252,255,0.97)'))
        line(g, t('listT'), d.x(61.5), d.y(74), HEI(5.2, o.a, 800, { align: 'left', maxW: d.S * 30 }))
        list.forEach((s, i) => {
          const y = 89 + i * 13
          checkBox(g, d.x(63.4), d.y(y), 2, o.a)
          line(g, s, d.x(68), d.y(y + 0.2), HEI(4.6, o.a, 700, { align: 'left', maxW: d.S * 24 }))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 10 人物 + 聊天式评论气泡：左半屏人物，右边四条白色评论（气泡里左边一个小圆头像 + 深蓝用户名 + 评论），最下一条深色输入框（蓝色发送）
// ═══════════════════════════════════════════════════════════════════
const Y10 = [24, 52, 80, 108]
talk({
  id: 'p37-comments',
  name: '评论区·人物白色评论气泡',
  theme: 'ink',
  a: '#3D7BF0',
  round: 0,
  texts: [
    ['comments', '四条评论（用户名 评论 / …）', '用户A 这个问题很有代表性！/用户B 步骤很清晰，点赞👍/用户C 有没有具体案例？/用户D 收藏了，回头再看！'],
    ['input', '输入框提示', '欢迎评论你的想法...']
  ],
  cells: [halfLeft(46)],
  gx: [
    [36, 2.6],
    [100, 1]
  ],
  over: (o, t, d) => {
    const { g } = d
    mod(o, 'comments', '评论气泡', () => {
      const ink = pcol(o, 'commentInk', '字色', NAVY)
      const fill = pcol(o, 'commentCol', '气泡颜色', '#F4F7FC')
      items(t('comments'), 5).forEach((s, i) => {
        const y = Y10[i] ?? Y10[3] + (i - 3) * 28
        const [name, msg] = split2(s)
        const tName = HEI(4.3, ink, 800, { align: 'left' })
        const tMsg = HEI(4.3, ink, 600, { align: 'left' })
        const tw = Math.max(textW(g, name, tName), textW(g, msg, tMsg)) / d.S
        const w = Math.min(58, Math.max(32, 16 + tw))
        slide(g, kAt(o, 0.2, i, 0.14, 0.5), d.s(10), 0, () => {
          bubble(g, d.x(40), d.y(y), d.S * w, d.S * 17, 4.2, fill, { shadow: 'rgba(0,0,0,0.3)' })
          const c = g.c
          c.save()
          c.beginPath()
          c.arc(d.x(45.6), d.y(y + 8.5), d.s(4.1), 0, Math.PI * 2)
          c.fillStyle = '#D5E1F3'
          c.fill()
          c.lineWidth = Math.max(1, d.s(0.35))
          c.strokeStyle = '#FFFFFF'
          c.stroke()
          c.restore()
          tico(g, 'user', d.x(45.6), d.y(y + 8.8), 2.3, '#3A5A8E', { solid: true })
          line(g, name, d.x(51.4), d.y(y + 5.4), { ...tName, maxW: d.S * (w - 13) })
          line(g, msg, d.x(51.4), d.y(y + 12), { ...tMsg, maxW: d.S * (w - 13) })
        })
      })
    })
    mod(o, 'input', '输入框', () => {
      const ink = pcol(o, 'inputInk', '字色', W)
      rise(g, kAt(o, 0.8, 0, 0, 0.5), () => {
        // 两头各自落位（横屏里跨过插缝跟着拉长）
        bubble(g, d.x(3), d.y(150), d.x(97) - d.x(3), d.S * 15, 4.2, pcol(o, 'inputCol', '输入框颜色', 'rgba(40,60,96,0.78)'), { edge: 'rgba(255,255,255,0.18)', edgeW: 0.22, shadow: 'rgba(0,0,0,0.3)' })
        line(g, t('input'), d.x(8), d.y(157.6), HEI(4.6, rgba(ink, 0.88), 500, { align: 'left', maxW: d.S * 70 }))
        tico(g, 'send', d.x(89.5), d.y(157.5), 3.2, o.a, { solid: true, hole: '#283C60' })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 11 极简纯文案 + 小头像：居中三行特大白色粗字，下面一行蓝字，最下一个白边小圆头像
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p37-bold-center',
  name: '专注才能深入·居中大字小头像',
  theme: 'ink',
  a: '#5B95F5',
  texts: [
    ['t', '大字（\\n 换行）', '专注\n才能\n深入'],
    ['sub', '蓝色一行', '做深比做多更重要']
  ],
  cells: [who(oval(50, 132, 21))],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, { col: '#FFFFFF', w: 0.7, shadow: 'rgba(0,0,0,0.35)', blur: 2.5 })
    mod(o, 't', '大字', () => {
      const ink = pcol(o, 'tInk', '字色', W)
      t('t')
        .split('\n')
        .forEach((r, i) =>
          rise(g, kAt(o, 0.1, i, 0.12, 0.5), () => line(g, r, d.x(50), d.y(56 + i * 16.5), HEI(14, ink, 900, { align: 'center', maxW: d.S * 84, shadow: SH, ls: 0.04 })))
        )
    })
    heading(o, t, d, 'sub', '蓝色一行', 50, 106, 6.2, 800, 0.5, null, 'center', 86)
  }
})

// ═══════════════════════════════════════════════════════════════════
// 12 动态结束页（CTA + 图标）：整屏口播压暗，两行白色大字（点赞 · 评论 · 关注 / 下期见！👋），三颗发亮的蓝色圆按钮（白色实心图标 + 字），
// 一颗白色长胶囊（深蓝字 + 蓝色铃铛），底下几道亮蓝光弧，几片蓝色小碎片
// ═══════════════════════════════════════════════════════════════════
const X12 = [18.5, 50, 81.5]
/** 碎片：x, y, 大小, 转角（度） */
const F12: Array<[number, number, number, number]> = [
  [6, 82, 1.5, 20],
  [12, 108, 1, -30],
  [93, 80, 1.6, -25],
  [89, 46, 0.9, 40]
]
talk({
  id: 'p37-cta-end',
  name: '点赞评论关注·下期见结束页',
  theme: 'ink',
  a: '#2F6BEA',
  texts: [
    ['t', '第一行', '点赞 · 评论 · 关注'],
    ['sub', '第二行', '下期见！👋'],
    ['btns', '三个按钮（/ 分隔）', '点赞/评论/关注'],
    ['icons', '按钮图标', '赞/留言/人'],
    ['pill', '底部胶囊', '点关注，不迷路！']
  ],
  cells: [host()],
  over: (o, t, d) => {
    const { g } = d
    veil(o, '#081A33', 0.78, 0.9)
    mod(o, 'arcs', '底部光弧', () => {
      const k = kAt(o, 0.2, 0, 0, 1)
      const xl = -d.ox / d.S - 2
      const xr = 100 + d.ox / d.S + 2
      const c = g.c
      c.save()
      c.shadowColor = rgba(o.a, 0.9)
      c.shadowBlur = d.s(3)
      path(g, spline([d.p(xl, 132), d.p(30, 116), d.p(72, 112), d.p(xr, 100)], 12), 'rgba(150,198,255,0.9)', 0.8, k)
      path(g, spline([d.p(xl, 140), d.p(36, 124), d.p(76, 120), d.p(xr, 110)], 12), 'rgba(90,150,255,0.6)', 0.45, k)
      c.restore()
    })
    mod(o, 'bits', '蓝色碎片', () => {
      F12.forEach(([x, y, r, deg], i) => {
        const fall = o.thumb ? 0 : Math.sin(o.t * 1.3 + i * 1.7) * 1.1
        withA(o, kAt(o, 0.35, i, 0.06, 0.5), () => {
          const c = g.c
          c.save()
          c.translate(d.x(x), d.y(y + fall))
          c.rotate(rad(deg + (o.thumb ? 0 : o.t * 15)))
          c.beginPath()
          rrSub(c, -d.s(r), -d.s(r * 0.45), d.s(r * 2), d.s(r * 0.9), d.s(0.2))
          c.fillStyle = i % 2 ? '#7FB0FF' : o.a
          c.fill()
          c.restore()
        })
      })
    })
    heading(o, t, d, 't', '第一行', 50, 52, 9.2, 900, 0.1, W, 'center', 94)
    heading(o, t, d, 'sub', '第二行', 50, 67, 9.2, 900, 0.2, W, 'center', 90)
    mod(o, 'btns', '三个圆按钮', () => {
      const ic = icosOf(t('icons'), ['thumb', 'speech', 'user'])
      const ink = pcol(o, 'btnInk', '字色', W)
      items(t('btns'), 3).forEach((s, i) => {
        const x = X12[i]
        popAt(g, kAt(o, 0.35, i, 0.1, 0.5), d.x(x), d.y(98), () => {
          const c = g.c
          c.save()
          c.shadowColor = rgba(o.a, 0.75)
          c.shadowBlur = d.s(3.5)
          c.beginPath()
          c.arc(d.x(x), d.y(98), d.s(10.5), 0, Math.PI * 2)
          const rg = c.createRadialGradient(d.x(x - 3), d.y(94), 0, d.x(x), d.y(98), d.s(10.5))
          rg.addColorStop(0, '#6FA3FF')
          rg.addColorStop(1, o.a)
          c.fillStyle = rg
          c.fill()
          c.shadowColor = 'transparent'
          c.lineWidth = Math.max(1, d.s(0.35))
          c.strokeStyle = 'rgba(190,215,255,0.8)'
          c.stroke()
          c.restore()
          tico(g, ic[i] ?? 'star', d.x(x), d.y(98), 5.2, W, { solid: true, hole: o.a })
          line(g, s, d.x(x), d.y(116.5), HEI(5.4, ink, 800, { align: 'center', maxW: d.S * 28, shadow: SH }))
        })
      })
    })
    mod(o, 'pill', '底部胶囊', () => {
      const ink = pcol(o, 'pillInk', '字色', NAVY)
      rise(g, kAt(o, 0.6, 0, 0, 0.5), () => {
        bubble(g, d.x(8), d.y(139), d.S * 84, d.S * 15, 7.5, pcol(o, 'pillCol', '胶囊颜色', '#FFFFFF'), { shadow: 'rgba(0,0,0,0.3)' })
        line(g, t('pill'), d.x(45), d.y(146.7), HEI(5.6, ink, 800, { align: 'center', maxW: d.S * 60 }))
        tico(g, 'bell', d.x(81.5), d.y(146.5), 4.2, o.a, { solid: true, hole: '#FFFFFF' })
      })
    })
  }
})
