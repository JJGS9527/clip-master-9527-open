/**
 * 排版 · 口播出镜 蓝白（「排版/EAdJG」9 款竖版口播模板（蓝白风格）：浅灰白底 + 宝蓝图标 + 半透明白卡 + 浅蓝细边人像）：
 * 大圆 + 四角关键词卡、左圆角人像 + 右竖卡、右上圆 + 左大列表、双圆并列（人像 + 素材）、顶部横幅 + 下方人像、
 * 环形图标圈、浮动素材缩略图、左圆 + 右斜标签、上方人像 + 底部关键词栏。
 * 每张卡顶上的编号 + 说明（「1 大圆人像居中 + 四角关键词卡片」）是图集标注，不做进画面。
 *
 * 量法：参考卡放大 2 倍裁图（_tmp_pb/p19/cNN.png，卡宽 ≈ 490 像素 = 100 单位，编号说明那一行之下才是版面），
 * 竖向按 9:16 重新排开。版面坐标见 elsTalk.ts。
 */
import { rrSub } from '../stickerPack/kit'
import { line } from './els'
import { type D, type O, type TIco, type TCell, HEI, block, card, cellIn, curve, dashArc, disc, dot, edge, icosOf, ico3d, items, kAt, mod, oval, path, pcol, personEdge, plus, popAt, rad, rect, rise, slide, talk, tico, who } from './elsTalk'
import { cc, cellSub } from './kit'

const INK = '#17213A'
const NAVY = '#1A2B5C'
const BLUE = '#2F62D8'
/** 人像描边：浅蓝细边 */
const RING = { col: '#C9D6EE', w: 0.5, shadow: 'rgba(70,100,170,0.16)', blur: 2.4 }

/** 一块整体乘透明度 */
function withA(o: O, a: number, fn: () => void): void {
  if (a <= 0) return
  o.c.save()
  o.c.globalAlpha *= Math.min(1, a)
  fn()
  o.c.restore()
}

/** 图标 + 一段字（一行或两行）：x 图标中心，tx 字左端 */
function iconWords(d: D, kind: TIco, x: number, y: number, r: number, tx: number, text: string, size: number, ink: string, col: string, style: 'disc' | 'solid' | 'line', maxW: number): void {
  const { g } = d
  if (style === 'disc') disc(g, kind, d.x(x), d.y(y), r, col, '#FFFFFF', '', 0, 0.56)
  else tico(g, kind, d.x(x), d.y(y), r, col, { solid: style === 'solid' })
  block(g, text, d.x(tx), d.y(y), HEI(size, ink, 800, { align: 'left', maxW: d.S * maxW }), 1.32)
}

// ═══════════════════════════════════════════════════════════════════
// 01 大圆人像居中 + 四角关键词卡片：中间一个大圆人像，上下左右四角四张半透明白卡（蓝色图标 + 一两行字）
// ═══════════════════════════════════════════════════════════════════
type Corner = { x: number; y: number; w: number; h: number; ix: number; tx: number; style: 'disc' | 'solid' }
// 四张卡的内角各压进圆里约 4 单位（同参考：卡片半盖着圆边）
const C01: Corner[] = [
  { x: 4.5, y: 39.2, w: 30.7, h: 22, ix: 12.6, tx: 19.8, style: 'solid' },
  { x: 58.4, y: 42.4, w: 36.9, h: 17, ix: 65.2, tx: 70.6, style: 'disc' },
  { x: 4.5, y: 118.8, w: 30.7, h: 22, ix: 12, tx: 19.4, style: 'solid' },
  { x: 62.5, y: 119, w: 32.2, h: 22, ix: 70.6, tx: 77.4, style: 'disc' }
]
talk({
  id: 'p19-corner-cards',
  name: '痛点方案·大圆四角关键词卡',
  theme: 'sky',
  a: BLUE,
  texts: [
    ['words', '四张卡（/ 分隔，左上 / 右上 / 左下 / 右下）', '痛点\n分析/解决方案/数据\n支持/行动\n号召'],
    ['icons', '图标', '痛点/闪电/饼图/号召']
  ],
  cells: [who(oval(49.2, 90, 72))],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, RING)
    mod(o, 'cards', '四角关键词卡', () => {
      const ic = icosOf(t('icons'), ['warn', 'bolt', 'pie', 'megaphone'])
      const ink = pcol(o, 'cardInk', '字色', INK)
      items(t('words'), 4).forEach((s, i) => {
        const c0 = C01[i]
        const from = i % 2 ? 1 : -1
        slide(g, kAt(o, 0.15, i, 0.1, 0.5), from * d.s(8), 0, () => {
          card(g, d.x(c0.x), d.y(c0.y), d.S * c0.w, d.S * c0.h, 3, 'soft')
          iconWords(d, ic[i], c0.ix, c0.y + c0.h / 2, c0.style === 'disc' ? 3.4 : 3.8, c0.tx, s, 4.8, ink, o.a, c0.style, c0.x + c0.w - c0.tx - 1.5)
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 02 左圆角人像框 + 右侧竖向素材堆叠：左边一张高圆角人像，右边三张淡白卡（蓝色图标 + 两行字）
// ═══════════════════════════════════════════════════════════════════
const Y02 = [28, 70, 112]
talk({
  id: 'p19-left-frame-stack',
  name: '市场数据·左人像框右竖卡',
  theme: 'sky',
  a: BLUE,
  round: 0.08,
  texts: [
    ['rows', '三张卡（/ 分隔）', '市场数据\n报告/行业案例\n拆解/实用方法\n工具'],
    ['icons', '图标', '增长/文档/灵感']
  ],
  cells: [who(rect(3.7, 28, 46.1, 120))],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, RING)
    mod(o, 'cards', '右侧三张卡', () => {
      const ic = icosOf(t('icons'), ['chartUp', 'doc', 'bulb'])
      const ink = pcol(o, 'cardInk', '字色', INK)
      items(t('rows'), 3).forEach((s, i) => {
        const y = Y02[i]
        slide(g, kAt(o, 0.15, i, 0.12, 0.5), d.s(8), 0, () => {
          card(g, d.x(53.3), d.y(y), d.S * 43.2, d.S * 36, 3, 'mist')
          iconWords(d, ic[i], 61.8, y + 18, 4.6, 70.6, s, 5.1, ink, o.a, i === 2 ? 'line' : 'solid', 24.6)
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 03 圆形人像右上 + 左侧大关键词列表：右上圆人像，左边大字「4大核心 / 关键词」，下面四行（宝蓝圆底白图标 + 两组词）
// ═══════════════════════════════════════════════════════════════════
const Y03 = [92, 113, 134, 155]
talk({
  id: 'p19-big-list',
  name: '4大核心·右上圆左大列表',
  theme: 'sky',
  a: '#2155C4',
  texts: [
    ['t', '大标题', '4大核心\n关键词'],
    ['rows', '四行（/ 分隔）', '定位  精准/内容  专业/转化  高效/用户  信任'],
    ['icons', '图标', '定位/内容/时间/人']
  ],
  cells: [who(oval(68.6, 50, 54))],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, RING)
    mod(o, 't', '大标题', () => {
      rise(g, kAt(o, 0.1, 0, 0, 0.6), () => block(g, t('t'), d.x(6), d.y(46), HEI(7.6, pcol(o, 'tInk', '字色', NAVY), 900, { align: 'left', maxW: d.S * 34 }), 1.42))
    })
    mod(o, 'rows', '四行列表', () => {
      const ic = icosOf(t('icons'), ['target', 'brief', 'clock', 'user'])
      const ink = pcol(o, 'rowInk', '字色', INK)
      items(t('rows'), 4).forEach((s, i) => {
        const y = Y03[i]
        slide(g, kAt(o, 0.3, i, 0.1, 0.5), -d.s(8), 0, () => {
          disc(g, ic[i], d.x(11), d.y(y), 5.6, o.a, '#FFFFFF', '', 0, 0.55)
          line(g, s, d.x(21), d.y(y), HEI(5.4, ink, 700, { align: 'left', maxW: d.S * 70 }))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 04 双圆并列（人像 + 素材）：一张淡白大面板里，左边椭圆人像、右边稍小的椭圆素材，中间一道虚线弯箭头，素材下面两行说明
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p19-twin-ovals',
  name: '素材示例·双圆并列',
  theme: 'sky',
  a: '#28407A',
  texts: [['cap', '素材说明', '素材示例\n产品介绍页']],
  cells: [who(oval(27.5, 76, 46.7, 66)), oval(75, 87, 39.4, 52, { hold: 'clip' })],
  back: (o, d) => {
    const k = kAt(o, 0, 0, 0, 0.5)
    withA(o, k, () => card(d.g, d.x(3.7), d.y(30), d.S * 92.6, d.S * 122, 4, 'soft', 'rgba(255,255,255,0.55)', 'rgba(214,224,242,1)'))
  },
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, RING)
    mod(o, 'ring2', '素材描边', () => edge(o, d, 1, pcol(o, 'ring2Col', '描边颜色', RING.col), 0.5, cellIn(o, 1), RING.shadow, RING.blur))
    mod(o, 'arrow', '虚线箭头', () => {
      path(g, curve(d.p(43, 111), d.p(50, 121), d.p(58.4, 113.5)), o.a, 0.42, kAt(o, 0.35, 0, 0, 0.7), [1, 1], 1.9)
    })
    mod(o, 'cap', '素材说明', () => {
      rise(g, kAt(o, 0.5, 0, 0, 0.5), () => block(g, t('cap'), d.x(74.8), d.y(129.5), HEI(5.2, pcol(o, 'capInk', '字色', INK), 800, { align: 'center', maxW: d.S * 40 }), 1.42))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 05 圆角人像在底部 + 顶部素材横幅：最上一条浅蓝渐变横幅（立体喇叭 + 大标题 + 一行小字），下面一张圆角人像
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p19-top-banner',
  name: '重磅方案·顶部横幅下人像',
  theme: 'sky',
  a: '#2F6BE0',
  round: 0.08,
  texts: [
    ['t', '横幅标题', '重磅方案发布'],
    ['sub', '横幅小字', '提升效率 · 降低成本 · 增长业绩']
  ],
  cells: [who(rect(22, 62, 54.2, 96))],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, RING)
    mod(o, 'banner', '顶部横幅', () => {
      rise(g, kAt(o, 0.1, 0, 0, 0.55), () => {
        const c = g.c
        const x = d.x(4.5)
        const y = d.y(22)
        const w = d.S * 90.6
        const h = d.S * 29
        const lg = c.createLinearGradient(x, y, x + w, y + h)
        lg.addColorStop(0, pcol(o, 'bannerA', '横幅颜色（左）', '#DCEEFF'))
        lg.addColorStop(1, pcol(o, 'bannerB', '横幅颜色（右）', '#8CBDF6'))
        card(g, x, y, w, h, 4, 'white', '')
        c.save()
        c.beginPath()
        rrSub(c, x, y, w, h, d.s(4))
        c.fillStyle = lg
        c.fill()
        c.restore()
      })
    })
    mod(o, 'horn', '喇叭', () => {
      const [x, y] = d.p(16.6, 36.5)
      popAt(g, kAt(o, 0.3, 0, 0, 0.5), x, y, () => ico3d(g, 'megaphone', x, y, 7.4))
    })
    mod(o, 't', '横幅标题', () => {
      rise(g, kAt(o, 0.35, 0, 0, 0.5), () => line(g, t('t'), d.x(30.6), d.y(32), HEI(7.6, pcol(o, 'tInk', '字色', '#1C2B48'), 900, { align: 'left', maxW: d.S * 60 })))
    })
    mod(o, 'sub', '横幅小字', () => {
      rise(g, kAt(o, 0.45, 0, 0, 0.5), () => line(g, t('sub'), d.x(29.8), d.y(43.4), HEI(3.9, pcol(o, 'subInk', '字色', '#223152'), 600, { align: 'left', maxW: d.S * 62 })))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 06 圆形人像 + 环形素材图标圈：中间圆人像，外面一圈浅蓝虚线，环上六个白圆底蓝图标，图标下面各一两行字
// ═══════════════════════════════════════════════════════════════════
const A06 = [-90, -35, 29, 90, 151, 215]
const R06 = 43
talk({
  id: 'p19-icon-ring',
  name: '环形素材图标圈·六个关键词',
  theme: 'sky',
  a: BLUE,
  texts: [
    ['words', '六个词（/ 分隔，从正上方顺时针）', '行业\n数据/用户\n调研/解决方案/成功\n案例/工具\n支持/工具\n数据'],
    ['icons', '图标', '增长/用户/拼图/文件夹/工具/柱状图']
  ],
  cells: [who(oval(48.2, 88, 52))],
  over: (o, t, d) => {
    const { g } = d
    const [cx, cy] = d.p(48.2, 88)
    personEdge(o, d, RING)
    mod(o, 'ring', '虚线圈', () => {
      const k = kAt(o, 0.05, 0, 0, 1)
      dashArc(g, cx, cy, d.S * R06, -Math.PI / 2, Math.PI * 1.5, pcol(o, 'ringCol2', '虚线颜色', 'rgba(150,182,232,0.85)'), 0.3, [1.2, 1.4], k)
        ;[-62, 0, 58, 120, 182, 245].forEach((a) => withA(o, k, () => dot(g, cx + Math.cos(rad(a)) * d.S * R06, cy + Math.sin(rad(a)) * d.S * R06, 0.75, 'rgba(150,182,232,0.95)')))
    })
    mod(o, 'icons', '环上图标', () => {
      const ic = icosOf(t('icons'), ['chartUp', 'users', 'puzzle', 'folder', 'gear', 'bars'])
      const ink = pcol(o, 'iconInk', '字色', INK)
      items(t('words'), 6).forEach((s, i) => {
        const a = rad(A06[i])
        const x = cx + Math.cos(a) * d.S * R06
        const y = cy + Math.sin(a) * d.S * R06
        popAt(g, kAt(o, 0.25, i, 0.08, 0.5), x, y, () => {
          const c = g.c
          c.save()
          c.shadowColor = 'rgba(60,90,160,0.18)'
          c.shadowBlur = d.s(2)
          c.beginPath()
          c.arc(x, y, d.s(6.6), 0, Math.PI * 2)
          c.fillStyle = '#FFFFFF'
          c.fill()
          c.restore()
          tico(g, ic[i], x, y, 3.6, o.a, { solid: true })
          const lines = s.split('\n').length
          block(g, s, x, y + d.s(9.6 + (lines - 1) * 3.1), HEI(4.8, ink, 800, { align: 'center', maxW: d.S * 22 }), 1.3)
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 07 圆角人像居中 + 浮动素材缩略图：中间圆角人像，四角四张微斜的白卡（上面素材缩略图、下面一行说明），周围几个浅蓝「+」
// ═══════════════════════════════════════════════════════════════════
type Thumb = { cx: number; cy: number; rot: number; hold: TIco }
// 四张卡压着人像框的四个角（同参考），转了角也不出画
const T07: Thumb[] = [
  { cx: 18.6, cy: 46, rot: -5, hold: 'chartUp' },
  { cx: 81, cy: 49, rot: 5, hold: 'flow' },
  { cx: 18.6, cy: 130, rot: 4, hold: 'mind' },
  { cx: 81, cy: 134, rot: -5, hold: 'phone' }
]
const TW = 28
const TH = 38
/** 卡片里素材格的中心（卡片中心 + 旋转后的偏移：图在卡片上半截） */
function thumbCell(t0: Thumb): TCell {
  const iw = TW - 3
  const ih = TH - 12.5
  const dy = -TH / 2 + 1.5 + ih / 2
  const a = rad(t0.rot)
  const cx = t0.cx - Math.sin(a) * dy
  const cy = t0.cy + Math.cos(a) * dy
  return { x: cx - iw / 2, y: cy - ih / 2, w: iw, h: ih, rotate: t0.rot, hold: t0.hold }
}
talk({
  id: 'p19-float-thumbs',
  name: '浮动素材缩略图·居中人像',
  theme: 'sky',
  a: '#8FB0EA',
  round: 0.06,
  texts: [['caps', '四张卡说明（/ 分隔）', '数据看板/流程图/思维导图/产品截图']],
  cells: [who(rect(28, 50, 44, 88)), ...T07.map(thumbCell)],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, RING, 0, [1, 2, 3, 4])
    const ink = pcol(o, 'capInk', '说明字色', INK)
    const caps = items(t('caps'), 4)
    // 四张白卡（挖出素材格）+ 说明：跟着各自的格子走，不做元件
    T07.forEach((t0, i) => {
      const k = cellIn(o, i + 1)
      if (k <= 0) return
      const q = cc(o, i + 1)
      const a = rad(t0.rot)
      const dy = -TH / 2 + 1.5 + (TH - 12.5) / 2
      // 卡片中心 = 格子中心往回挪
      const ccx = q.cx + Math.sin(a) * dy * d.S
      const ccy = q.cy - Math.cos(a) * dy * d.S
      withA(o, k, () => {
        const c = g.c
        c.save()
        // 挖掉这一格（素材从白卡里露出来）
        c.beginPath()
        c.rect(-2, -2, o.w + 4, o.h + 4)
        cellSub(o, i + 1)
        c.clip('evenodd')
        c.translate(ccx, ccy)
        c.rotate(a)
        card(g, -d.S * TW / 2, -d.S * TH / 2, d.S * TW, d.S * TH, 2.6, 'white')
        line(g, caps[i] ?? '', 0, d.S * (TH / 2 - 6.2), HEI(4.8, ink, 800, { align: 'center', maxW: d.S * (TW - 4) }))
        c.restore()
      })
    })
    // 浮动加号分上 / 两侧 / 下三组：一组散满全屏的话，缩放中心落在人像中间的空处，放大时上下两头直接飞出画面
    const PLUS: Array<[string, string, Array<[number, number, number]>]> = [
      ['plusTop', '浮动加号（上）', [[40, 33, 1.6], [59, 32, 2]]],
      ['plusSide', '浮动加号（两侧）', [[12, 86, 1.6], [88, 88, 1.6]]],
      ['plusLow', '浮动加号（下）', [[44, 152, 1.6], [33, 163, 1.1], [57, 164, 1.1]]]
    ]
    PLUS.forEach(([key, label, pts], j) =>
      mod(o, key, label, () => {
        const k = kAt(o, 0.4, 0, 0, 0.6)
        pts.forEach(([x, y, r], i) => {
          const bob = o.thumb ? 0 : Math.sin(o.t * 1.6 + i + j * 2.3) * 0.6
          plus(g, d.x(x), d.y(y + bob), r, o.a, 0.42, k)
        })
      })
    )
  }
})

// ═══════════════════════════════════════════════════════════════════
// 08 圆形人像在左 + 右侧斜向关键词标签：左边椭圆人像，右边四条蓝色飘带标签（左端燕尾、右端斜切，整条微微上扬）
// ═══════════════════════════════════════════════════════════════════
const Y08 = [48, 74, 100, 126]
talk({
  id: 'p19-slant-tags',
  name: '专业干货·左圆右斜标签',
  theme: 'sky',
  a: '#4A8DF2',
  texts: [
    ['tags', '四条标签（/ 分隔）', '专业 干货/实战 方法/避坑 指南/进阶 技巧'],
    ['icons', '图标', '奖章/实战/避坑/进阶']
  ],
  cells: [who(oval(25, 78, 42.7, 64))],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, RING)
    mod(o, 'tags', '斜向标签', () => {
      const ic = icosOf(t('icons'), ['medal', 'check', 'warn', 'puzzle'])
      const a0 = pcol(o, 'tagA', '标签颜色（左）', '#6CAAFF')
      // 右端 = 主色（元件自己的「主色」能单独改）
      const b0 = o.a
      items(t('tags'), 4).forEach((s, i) => {
        const y = Y08[i]
        const x0 = i === 3 ? 46 : 48.4
        const w = 94.5 - x0
        slide(g, kAt(o, 0.15, i, 0.12, 0.5), d.s(10), 0, () => {
          const c = g.c
          c.save()
          c.translate(d.x(x0 + w / 2), d.y(y))
          c.rotate(rad(-6))
          const W = d.S * w
          const H = d.S * 11.2
          const notch = d.S * 3.2
          const sk = d.S * 2.4
          c.beginPath()
          c.moveTo(-W / 2, -H / 2)
          c.lineTo(W / 2 + sk / 2, -H / 2)
          c.lineTo(W / 2 - sk / 2, H / 2)
          c.lineTo(-W / 2, H / 2)
          c.lineTo(-W / 2 + notch, 0)
          c.closePath()
          const lg = c.createLinearGradient(-W / 2, 0, W / 2, 0)
          lg.addColorStop(0, a0)
          lg.addColorStop(1, b0)
          c.shadowColor = 'rgba(40,90,190,0.25)'
          c.shadowBlur = d.s(1.8)
          c.shadowOffsetY = d.s(0.5)
          c.fillStyle = lg
          c.fill()
          c.restore()
          c.save()
          c.translate(d.x(x0 + w / 2), d.y(y))
          c.rotate(rad(-6))
          tico(g, ic[i], -W / 2 + notch + d.s(5.4), 0, 2.9, '#FFFFFF', { lw: 0.13 })
          line(g, s, -W / 2 + notch + d.s(10.6), d.s(0.2), HEI(5.4, '#FFFFFF', 800, { align: 'left', maxW: W - notch - d.s(14) }))
          c.restore()
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 09 圆角人像下方 + 底部关键词栏：上面一张圆角人像，下面一条淡白长栏，四格（宝蓝图标 + 两行字），格间细竖线
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p19-bottom-bar',
  name: '知识干货·底部四格关键词栏',
  theme: 'sky',
  a: BLUE,
  round: 0.07,
  texts: [
    ['words', '四格（/ 分隔）', '知识\n干货/工具\n推荐/案例\n分析/成长\n路径'],
    ['icons', '图标', '知识/工具/文档/立方体']
  ],
  cells: [who(rect(13, 22, 73.3, 88))],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, RING)
    mod(o, 'bar', '底部关键词栏', () => {
      const ic = icosOf(t('icons'), ['book', 'pen', 'doc', 'cube'])
      const ink = pcol(o, 'barInk', '字色', INK)
      rise(g, kAt(o, 0.1, 0, 0, 0.55), () => card(g, d.x(4.4), d.y(117), d.S * 91.6, d.S * 44, 4, 'soft'))
      const list = items(t('words'), 5)
      const n = Math.max(1, list.length)
      const cw = 91.6 / n
      list.forEach((s, i) => {
        const cx = 4.4 + cw * (i + 0.5)
        popAt(g, kAt(o, 0.25, i, 0.1, 0.5), d.x(cx), d.y(130), () => {
          tico(g, ic[i] ?? 'star', d.x(cx), d.y(128.5), 4.4, o.a, { solid: true })
          block(g, s, d.x(cx), d.y(146.5), HEI(5, ink, 800, { align: 'center', maxW: d.S * (cw - 3) }), 1.36)
        })
        if (i > 0) path(g, [d.p(4.4 + cw * i, 123), d.p(4.4 + cw * i, 155)], 'rgba(205,216,236,1)', 0.18, kAt(o, 0.2, 0, 0, 0.5))
      })
    })
  }
})
