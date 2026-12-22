/**
 * 排版 · 口播出镜 深蓝（「排版/Ew7Ot」9 款竖版口播布局：深海军蓝底 + 白字 + 人像蒙版）：
 * 大圆人像 + 浮动关键词、圆角人像 + 右侧卡片堆叠、上圆下卡、居中人像 + 两侧面板、椭圆人像 + 左列表、
 * 上卡下圆、双椭圆 VS、斜边人像 + 斜向标签、椭圆人像 + 左卡 + 底栏。
 * 每张卡上方「1. 圆形人物蒙版中心 + 浮动关键词」这类是图集标注，不做进画面。
 *
 * 量法：参考卡放大 2 倍裁图（_tmp_pb/p17/cNN.png，卡宽 ≈ 500 像素 = 100 单位），竖向按 9:16 重新排开（参考卡比 9:16 矮）：
 * 人像框 / 卡片高度按比例拉长，字号、图标、圆的大小不拉。版面坐标见 elsTalk.ts。
 */
import { rrSub } from '../stickerPack/kit'
import { line } from './els'
import { type D, type O, type T, type TIco, HEI, capsule, card, cellIn, curve, dashArc, disc, dot, edge, holed, icosOf, items, kAt, mod, orb, oval, path, pcol, personEdge, pnum, popAt, rad, rect, rise, slantPath, slide, sparkle, talk, tico, two, vsBadge, who } from './elsTalk'
import { cc } from './kit'

const W = '#FFFFFF'
const BLUE = '#4F7DCB'
const INK = '#161B26'
/** 人像描边：浅蓝白细边 + 一圈蓝色柔光 */
const RING = { col: '#D5E0F0', w: 0.6, shadow: 'rgba(110,150,230,0.5)', blur: 3.2 }
const SH = 'rgba(0,0,0,0.38)'

type HeadOpt = { x?: number; maxW?: number; ink?: string; shadow?: boolean }

/** 居中大标题 / 副标题（元件）：字色可调 */
function heading(o: O, t: T, d: D, key: string, label: string, y: number, size: number, weight: number, delay: number, h: HeadOpt = {}): void {
  mod(o, key, label, () => {
    const ink = pcol(o, `${key}Ink`, '字色', h.ink ?? W)
    rise(d.g, kAt(o, delay, 0, 0, 0.6), () =>
      line(d.g, t(key), d.x(h.x ?? 50), d.y(y), HEI(size, ink, weight, { align: 'center', maxW: d.S * (h.maxW ?? 92), shadow: h.shadow === false ? undefined : SH }))
    )
  })
}

/** 一块整体乘透明度 */
function withA(o: O, a: number, fn: () => void): void {
  if (a <= 0) return
  o.c.save()
  o.c.globalAlpha *= Math.min(1, a)
  fn()
  o.c.restore()
}

/** 闪烁系数（缩略图恒 1） */
const twinkle = (o: O, i: number): number => (o.thumb ? 1 : 0.65 + 0.35 * Math.sin(o.t * 2.2 + i * 1.7))

// ═══════════════════════════════════════════════════════════════════
// 01 大圆人像居中 + 浮动关键词：上半一个大圆人像，两段虚线弧绕着，光点 / 小星 / 蓝色光球；
// 下面「高效沟通」+ 副标 + 一排四个深色胶囊
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p17-orbit-pills',
  name: '高效沟通·大圆浮动关键词',
  theme: 'navy',
  a: BLUE,
  texts: [
    ['t', '标题', '高效沟通'],
    ['sub', '副标题', '让表达更有影响力'],
    ['tags', '关键词（/ 分隔）', '清晰/共情/结构/行动']
  ],
  cells: [who(oval(50, 63, 72))],
  over: (o, t, d) => {
    const { g } = d
    const [cx, cy] = d.p(50, 63)
    const R = 36 * d.S
    personEdge(o, d, RING)
    mod(o, 'orbit', '环绕虚线 + 光点', () => {
      const k = kAt(o, 0.1, 0, 0, 1)
      const spin = o.thumb ? 0 : o.t * 0.06
      const col = pcol(o, 'orbitCol', '虚线颜色', 'rgba(214,228,255,0.8)')
      dashArc(g, cx, cy, R * 1.14, rad(147) + spin, rad(219) + spin, col, 0.34, [1.2, 1.3], k)
      dashArc(g, cx, cy, R * 1.12, rad(-52) + spin, rad(-5) + spin, col, 0.34, [1.2, 1.3], k)
      // 右上小虚线圈
      const [rx, ry] = d.p(89.4, 30.9)
      dashArc(g, rx, ry, d.s(2.8), 0, Math.PI * 2, 'rgba(230,238,255,0.85)', 0.32, [0.5, 0.75], k)
      const pts: Array<[number, number, number]> = [
        [8.2, 29.4, 0.6],
        [16.2, 29.4, 0.45],
        [4.4, 64, 0.45],
        [89.4, 75.2, 0.45]
      ]
      pts.forEach(([x, y, r], i) => withA(o, k * twinkle(o, i), () => dot(g, ...d.p(x, y), r, '#EAF1FF', 1)))
      const stars: Array<[number, number, number]> = [
        [7, 49.1, 1.4],
        [25.8, 49.1, 1.1],
        [85.8, 51.2, 1.3],
        [74, 45.9, 1],
        [66.5, 90.8, 1.2]
      ]
      stars.forEach(([x, y, r], i) => sparkle(g, ...d.p(x, y), r * twinkle(o, i + 3), '#F2F6FF', k))
    })
    mod(o, 'orbs', '光球', () => {
      const k = kAt(o, 0.25, 0, 0, 0.6)
      orb(g, ...d.p(12.5, 89.8), 5.8, o.a, k)
      orb(g, ...d.p(95.4, 91.9), 9.6, '#15304F', k)
    })
    heading(o, t, d, 't', '标题', 119, 13, 900, 0.3)
    heading(o, t, d, 'sub', '副标题', 135, 6.2, 500, 0.45)
    mod(o, 'tags', '关键词胶囊', () => {
      const list = items(t('tags'), 6)
      const n = Math.max(1, list.length)
      const gap = 3.3
      const w = (92 - gap * (n - 1)) / n
      list.forEach((s, i) => {
        const x = 4 + w / 2 + i * (w + gap)
        const k = kAt(o, 0.55, i, 0.08, 0.45)
        popAt(g, k, d.x(x), d.y(151.5), () => capsule(g, s, d.x(x), d.y(151.5), 10.4, 'glass', HEI(4.4, W, 600), w * d.S))
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 02 圆角人像左 + 右侧素材堆叠：左边高高的圆角人像，右边三张白卡（蓝色图标 + 标题 + 小字）压在人像右沿上，
// 第一、二张卡之间一颗蓝色「+」
// ═══════════════════════════════════════════════════════════════════
const C02 = [31.1, 69.1, 107.1]
talk({
  id: 'p17-side-stack',
  name: '素材堆叠·圆角人像右侧白卡',
  theme: 'navy',
  a: BLUE,
  round: 0.09,
  texts: [
    ['cards', '三张卡（标题 说明/…）', 'PPT模板 现代 · 专业 · 简洁/数据图表 可视化 · 清晰 · 专业/配色方案 高级 · 统一 · 舒适'],
    ['icons', '图标（/ 分隔）', '文档/图片/配色']
  ],
  cells: [who(rect(4.5, 22, 49.8, 124))],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, { ...RING, shadow: '' })
    mod(o, 'cards', '右侧三张卡', () => {
      const rows = items(t('cards'), 3).map(two)
      const ic = icosOf(t('icons'), ['doc', 'image', 'palette'])
      const ink = pcol(o, 'cardInk', '卡片标题色', INK)
      rows.forEach(([h, s], i) => {
        const y = C02[i]
        const k = kAt(o, 0.15, i, 0.12, 0.5)
        slide(g, k, d.s(10), 0, () => {
          card(g, d.x(48.6), d.y(y), d.S * 48.2, d.S * 31.2, 2.8, 'white', '#F4F5F9')
          const my = d.y(y + 15.6)
          tico(g, ic[i], d.x(56.7), my, 4.4, o.a, { solid: true, lw: 0.16 })
          line(g, h, d.x(63.6), my - d.s(3.4), HEI(5.2, ink, 800, { align: 'left', maxW: d.S * 31 }))
          line(g, s, d.x(63.6), my + d.s(4.4), HEI(3.3, '#3B4252', 500, { align: 'left', maxW: d.S * 31 }))
        })
      })
    })
    mod(o, 'plus', '加号按钮', () => {
      const [x, y] = d.p(92.7, 66.4)
      popAt(g, kAt(o, 0.55, 0, 0, 0.45), x, y, () => disc(g, 'plus', x, y, 5.4, o.a, W, 'rgba(255,255,255,0.9)', 0.35, 0.9))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 03 柔和圆形人物上部 + 底部素材卡片：上面一个圆人像，下面一大张浅色卡压住圆的下沿，
// 卡里标题 + 副标 + 三张白色小卡（素材图 + 两行说明）
// ═══════════════════════════════════════════════════════════════════
const X03 = [6.4, 35.9, 65.3]
const SUBW = 27.1
const SUBY = 104
const SUBH = 62
const HOLD03: TIco[] = ['mind', 'image', 'bulb']
talk({
  id: 'p17-top-circle-cards',
  name: '内容创作灵感·上圆下三卡',
  theme: 'navy',
  a: BLUE,
  round: 0.1,
  texts: [
    ['t', '标题', '内容创作灵感'],
    ['sub', '副标题', '从idea到优质内容'],
    ['caps', '三张卡说明（标题 说明/…）', '思维导图 梳理思路/参考素材 寻找灵感/灵感笔记 记录闪光点']
  ],
  cells: [who(oval(50.4, 41, 62)), ...X03.map((x, i) => rect(x + 1.6, SUBY + 1.6, SUBW - 3.2, 34, { hold: HOLD03[i], stretch: true }))],
  // 横屏 / 方屏：大卡跟着变宽，三张小卡各自插一份变宽（中间那张两边各半份，圆人像和标题留在正中）、卡间和两边也各插一份
  gx: [
    [0, 0.12],
    [20, 0.12],
    [34, 0.2],
    [45, 0.06],
    [56, 0.06],
    [64, 0.2],
    [79, 0.12],
    [100, 0.12]
  ],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, RING)
    // 大卡 + 三张小卡（挖出素材格）：版面底板，不做元件
    const panel = pcol(o, 'panelCol', '大卡颜色', '#E6EAF3')
    slide(g, kAt(o, 0.05, 0, 0, 0.5), 0, d.s(8), () => {
      holed(o, g, d.x(3.6), d.y(69), d.x(96.6) - d.x(3.6), d.S * 101, 4, 'white', [1, 2, 3], panel)
      X03.forEach((x, i) => holed(o, g, d.x(x), d.y(SUBY), d.x(x + SUBW) - d.x(x), d.S * SUBH, 2.8, 'white', [i + 1], '#FFFFFF'))
    })
    heading(o, t, d, 't', '标题', 82.5, 7.4, 900, 0.2, { ink: '#1A2030', shadow: false })
    heading(o, t, d, 'sub', '副标题', 94.5, 4.8, 500, 0.35, { ink: '#1E2433', shadow: false, maxW: 86 })
    const capInk = pcol(o, 'capInk', '小卡说明字色', '#1E2433')
    items(t('caps'), 3)
      .map(two)
      .forEach(([h, s], i) => {
        const q = cc(o, i + 1)
        withA(o, cellIn(o, i + 1), () => {
          line(g, h, q.cx, q.b + d.s(9.5), HEI(4.4, capInk, 800, { align: 'center', maxW: q.w }))
          line(g, s, q.cx, q.b + d.s(18), HEI(3.9, '#3B4252', 500, { align: 'center', maxW: q.w }))
        })
      })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 04 圆角人像居中 + 两侧关键词面板：中间圆角人像，左右各四块灰蓝半透明面板（白圆底蓝图标 + 白字）；
// 下面大标题 + 副标
// ═══════════════════════════════════════════════════════════════════
const Y04 = [23.4, 49.5, 75.3, 101.2]
talk({
  id: 'p17-center-panels',
  name: '打造高转化演讲·居中人像两侧面板',
  theme: 'navy',
  a: '#3F6FC4',
  round: 0.1,
  texts: [
    ['left', '左侧四条（/ 分隔）', '目标明确/受众分析/内容结构/视觉强化'],
    ['right', '右侧四条（/ 分隔）', '故事化表达/互动设计/行动号召/持续优化'],
    ['iconsL', '左侧图标', '目标/用户/结构/视觉'],
    ['iconsR', '右侧图标', '书/互动/号召/优化'],
    ['t', '标题', '打造高转化演讲'],
    ['sub', '副标题', '专业 · 实用 · 落地']
  ],
  cells: [who(rect(31.6, 18, 38.8, 108))],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, { ...RING, shadow: '' })
    const side = (key: string, label: string, x0: number, w: number, icons: string, fb: TIco[], from: number): void =>
      mod(o, key, label, () => {
        const ic = icosOf(t(icons), fb)
        items(t(key), 4).forEach((s, i) => {
          const y = Y04[i]
          slide(g, kAt(o, 0.15, i, 0.1, 0.5), from * d.s(8), 0, () => {
            card(g, d.x(x0), d.y(y), d.S * w, d.S * 21.7, 2.4, 'slate')
            const my = d.y(y + 10.85)
            disc(g, ic[i], d.x(x0 + 5.6), my, 3.4, '#F4F7FC', o.a, '', 0, 0.62)
            line(g, s, d.x(x0 + 10.6), my, HEI(3.5, W, 600, { align: 'left', maxW: d.S * (w - 11.6) }))
          })
        })
      })
    side('left', '左侧面板', 2.4, 28, 'iconsL', ['target', 'users', 'grid', 'eye'], -1)
    side('right', '右侧面板', 71.4, 27, 'iconsR', ['book', 'chat', 'megaphone', 'refresh'], 1)
    heading(o, t, d, 't', '标题', 142, 8.9, 900, 0.45)
    heading(o, t, d, 'sub', '副标题', 156, 5.2, 500, 0.6)
  }
})

// ═══════════════════════════════════════════════════════════════════
// 05 椭圆人像右侧 + 左侧关键词列表：右边一个竖椭圆人像（白细边），左边五行（蓝圆底白图标 + 白字），行间虚线；
// 下面一行大字 + 描边胶囊
// ═══════════════════════════════════════════════════════════════════
const Y05 = [25, 46, 67, 88, 109]
talk({
  id: 'p17-oval-list',
  name: '说服力·右椭圆人像左列表',
  theme: 'navy',
  a: '#5B7FD6',
  texts: [
    ['rows', '五行（/ 分隔）', '观点鲜明/数据支撑/案例佐证/简洁有力/真诚表达'],
    ['icons', '图标', '观点/统计/效率/文档/真诚'],
    ['t', '标题', '让你的口播更有说服力'],
    ['tag', '胶囊', '干货 · 方法 · 案例']
  ],
  cells: [who(oval(73.3, 67, 52.6, 92))],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, { col: '#E4E9F2', w: 0.55, shadow: 'rgba(110,150,230,0.35)', blur: 2.6 })
    mod(o, 'rows', '左侧列表', () => {
      const list = items(t('rows'), 5)
      const ic = icosOf(t('icons'), ['mail', 'bars', 'brief', 'doc', 'heart'])
      const sep = pcol(o, 'sepCol', '分隔虚线颜色', 'rgba(255,255,255,0.32)')
      list.forEach((s, i) => {
        const y = Y05[i]
        const k = kAt(o, 0.15, i, 0.1, 0.5)
        slide(g, k, -d.s(8), 0, () => {
          disc(g, ic[i], d.x(10.5), d.y(y), 5.2, o.a, W, '', 0, 0.56)
          line(g, s, d.x(19.6), d.y(y), HEI(5.2, W, 600, { align: 'left', maxW: d.S * 26 }))
        })
        if (i < list.length - 1) path(g, [d.p(8, y + 10.5), d.p(45, y + 10.5)], sep, 0.22, k, [0.9, 0.8])
      })
    })
    heading(o, t, d, 't', '标题', 134, 7.2, 900, 0.55, { x: 50.6 })
    mod(o, 'tag', '描边胶囊', () => {
      popAt(g, kAt(o, 0.7, 0, 0, 0.45), d.x(50), d.y(151), () =>
        capsule(g, t('tag'), d.x(50), d.y(151), 10, 'line', HEI(4.5, W, 600), d.S * 50, pcol(o, 'tagLine', '描边颜色', 'rgba(255,255,255,0.55)'))
      )
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 06 上方素材卡片 + 圆形人物下部：上面三张白卡（左边素材小图 + 标题 + 小字），下面圆人像（底部淡出），
// 压在人像下沿的大标题 + 副标
// ═══════════════════════════════════════════════════════════════════
const Y06 = [8, 32.5, 57]
const HOLD06: TIco[] = ['camera', 'lamp', 'mic']
talk({
  id: 'p17-cards-top-circle',
  name: '必备素材·上三卡下圆人像',
  theme: 'navy',
  a: BLUE,
  round: 0.12,
  texts: [
    ['cards', '三张卡（标题 说明/…）', '拍摄设备 手机 · 麦克风 · 稳定器/灯光道具 柔光 · 补光 · 背景布/收音设备 麦克风 · 领夹麦 · 录音笔'],
    ['t', '标题', '口播拍摄必备素材'],
    ['sub', '副标题', '提升专业感与舒适度']
  ],
  cells: [who(oval(48.4, 111, 68, 68, { fade: 'bottom' })), ...Y06.map((y, i) => rect(6.4, y + 1.6, 22.6, 18.8, { hold: HOLD06[i] }))],
  over: (o, t, d) => {
    const { g } = d
    // 圆人像上沿一道浅色弧光（下半淡出，不描整圈）
    mod(o, 'ring', '人像上沿弧光', () => {
      const q = cc(o, 0)
      const col = pcol(o, 'ringCol', '弧光颜色', 'rgba(205,220,245,0.85)')
      const lw = pnum(o, 'ringW', '弧光粗细', 0.5, 0, 3, 0.05)
      dashArc(g, q.cx, q.cy, q.w / 2, rad(195), rad(345), col, lw, null, kAt(o, 0.05, 0, 0, 0.5))
    })
    mod(o, 'cards', '上方三张卡', () => {
      const ink = pcol(o, 'cardInk', '卡片标题色', INK)
      items(t('cards'), 3)
        .map(two)
        .forEach(([h, s], i) => {
          const y = Y06[i]
          slide(g, kAt(o, 0.1, i, 0.12, 0.5), 0, -d.s(6), () => {
            holed(o, g, d.x(4.4), d.y(y), d.S * 91.2, d.S * 22, 2.8, 'white', [i + 1], '#F3F4F8')
            line(g, h, d.x(33), d.y(y + 7.6), HEI(5.2, ink, 800, { align: 'left', maxW: d.S * 60 }))
            line(g, s, d.x(33), d.y(y + 15), HEI(3.5, '#3B4252', 500, { align: 'left', maxW: d.S * 60 }))
          })
        })
    })
    heading(o, t, d, 't', '标题', 151, 8.4, 900, 0.45, { x: 48 })
    heading(o, t, d, 'sub', '副标题', 163, 5.6, 500, 0.6, { x: 48 })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 07 双椭圆人物 VS：左右两个竖椭圆（第 0 格口播、第 1 格放第二段人物 / 对比素材），中间深蓝 VS 圆章，
// 下面两道虚线箭头 + 大字 + 副标
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p17-vs-ovals',
  name: '两种风格·双椭圆VS',
  theme: 'navy',
  a: '#1E3256',
  texts: [
    ['t', '标题', '两种风格 两种表达'],
    ['sub', '副标题', '温柔知性 · 专业干练']
  ],
  cells: [who(oval(26.3, 64, 49.4, 80)), oval(74.4, 64, 48.8, 80, { hold: 'user' })],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, { col: '#F2F5FA', w: 0.6, shadow: 'rgba(110,150,230,0.35)', blur: 2.4 })
    mod(o, 'ring2', '右侧描边', () => edge(o, d, 1, pcol(o, 'ring2Col', '描边颜色', '#F2F5FA'), pnum(o, 'ring2W', '描边粗细', 0.6, 0, 3, 0.05), cellIn(o, 1)))
    mod(o, 'vs', 'VS 圆章', () => vsBadge(g, ...d.p(49.6, 64), 7.2, o.a, W, kAt(o, 0.3, 0, 0, 0.5)))
    mod(o, 'arrows', '虚线箭头', () => {
      const k = kAt(o, 0.45, 0, 0, 0.8)
      const col = pcol(o, 'arrowCol', '虚线颜色', 'rgba(225,235,255,0.85)')
      path(g, curve(d.p(34, 117), d.p(46, 118), d.p(52.4, 105)), col, 0.36, k, [1, 1], 1.8)
      path(g, curve(d.p(63, 114), d.p(76, 120), d.p(86, 109)), col, 0.36, k, [1, 1])
      withA(o, k, () => dot(g, ...d.p(63, 114), 0.6, '#E3746F'))
    })
    heading(o, t, d, 't', '标题', 134, 8.6, 900, 0.55, { x: 49 })
    heading(o, t, d, 'sub', '副标题', 148, 5.6, 500, 0.7, { x: 47 })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 08 圆角人像 + 对角线关键词：左边人像右沿是一道斜边，斜边外一条浅蓝斜带；右边四块深蓝斜切标签沿斜带错开排下来；
// 右上一小段点线；下面大字 + 副标
// ═══════════════════════════════════════════════════════════════════
const TOP08 = 8
const BOT08 = 126
/** 斜边在 y 处的 x（人像右沿）：上 61.7 → 下 40.5 */
const edgeX08 = (y: number): number => 61.7 + ((40.5 - 61.7) * (y - TOP08)) / (BOT08 - TOP08)
const Y08 = [38.2, 60.2, 82.4, 104.4]
talk({
  id: 'p17-diag-tags',
  name: '进阶技巧·斜边人像斜向标签',
  theme: 'navy',
  a: '#3A62A8',
  round: 0.07,
  texts: [
    ['tags', '四个标签（/ 分隔）', '选题精准/表达清晰/节奏把控/情绪感染'],
    ['icons', '图标', '人/分析/话筒/笑脸'],
    ['t', '标题', '口播视频进阶技巧'],
    ['sub', '副标题', '拍出高赞内容']
  ],
  cells: [
    who({
      x: 4.5,
      y: TOP08,
      w: 57.2,
      h: BOT08 - TOP08,
      shape: 'poly',
      poly: [
        [4.5, TOP08],
        [61.7, TOP08],
        [40.5, BOT08],
        [4.5, BOT08]
      ]
    })
  ],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, { col: 'rgba(214,226,245,0.7)', w: 0.4 })
    mod(o, 'band', '浅蓝斜带', () => {
      const k = kAt(o, 0.05, 0, 0, 0.6)
      const col = pcol(o, 'bandCol', '斜带颜色', '#8FB2E6')
      const c = g.c
      c.save()
      c.globalAlpha *= Math.min(1, k * 1.4)
      const y1 = TOP08 + (BOT08 - TOP08) * k
      const q = (y: number, dx: number): [number, number] => d.p(edgeX08(y) + dx, y)
      c.beginPath()
        ;[q(TOP08, 3.5), q(TOP08, 11.2), q(y1, 11.2), q(y1, 3.5)].forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
      c.closePath()
      const lg = c.createLinearGradient(...d.p(60, TOP08), ...d.p(40, BOT08))
      lg.addColorStop(0, col)
      lg.addColorStop(1, 'rgba(143,178,230,0.55)')
      c.fillStyle = lg
      c.fill()
      c.restore()
      path(g, [d.p(83, 22), d.p(92, 12)], 'rgba(230,238,255,0.9)', 0.5, k, [0.3, 1.4])
    })
    mod(o, 'tags', '斜向标签', () => {
      const ic = icosOf(t('icons'), ['user', 'pie', 'mic', 'smile'])
      // 标签颜色 = 主色（元件自己的「主色」能单独改）
      const fill = o.a
      items(t('tags'), 4).forEach((s, i) => {
        const y = Y08[i]
        const x0 = edgeX08(y) - 6.8
        const w = Math.min(44, 96 - x0)
        slide(g, kAt(o, 0.2, i, 0.1, 0.5), d.s(10), 0, () => {
          const c = g.c
          c.save()
          c.beginPath()
          slantPath(c, d.x(x0), d.y(y - 5.05), d.S * (w - 2.9), d.S * 10.1, d.S * 2.9, d.S * 1.2)
          const lg = c.createLinearGradient(d.x(x0), 0, d.x(x0 + w), 0)
          lg.addColorStop(0, fill)
          lg.addColorStop(1, 'rgba(58,98,168,0.88)')
          c.fillStyle = lg
          c.shadowColor = 'rgba(0,0,0,0.3)'
          c.shadowBlur = d.s(1.6)
          c.fill()
          c.shadowColor = 'transparent'
          c.strokeStyle = 'rgba(255,255,255,0.22)'
          c.lineWidth = Math.max(1, d.s(0.15))
          c.stroke()
          c.restore()
          tico(g, ic[i], d.x(x0 + 8.4), d.y(y), 2.8, W, { solid: true, hole: fill })
          line(g, s, d.x(x0 + 14.6), d.y(y), HEI(4.9, W, 700, { align: 'left', maxW: d.S * (w - 18) }))
        })
      })
    })
    heading(o, t, d, 't', '标题', 145, 8.9, 900, 0.55, { x: 46 })
    heading(o, t, d, 'sub', '副标题', 159, 6.2, 500, 0.7, { x: 44.5 })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 09 大椭圆人像右 + 左侧三卡 + 底部通栏：右边竖椭圆人像，左边三张白卡（蓝色方块图标 + 标题 + 小字），
// 底下一条深蓝半透明通栏（白色靶心 + 大字 + 小字）
// ═══════════════════════════════════════════════════════════════════
const Y09 = [16, 49.25, 82.5]
talk({
  id: 'p17-oval-bar',
  name: '提升质感·右椭圆左卡底栏',
  theme: 'navy',
  a: '#4A75C9',
  texts: [
    ['cards', '三张卡（标题 说明/…）', '背景墙 干净 · 专业/装饰植物 自然 · 提升质感/桌面道具 简约 · 不抢风头'],
    ['icons', '图标', '背景墙/植物/道具'],
    ['bar', '通栏标题', '提升口播视频质感'],
    ['barSub', '通栏小字', '专业布置 · 轻松出片']
  ],
  cells: [who(oval(72.9, 64, 53.4, 96))],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, { col: '#E6EBF3', w: 0.6, shadow: 'rgba(110,150,230,0.35)', blur: 2.6 })
    mod(o, 'cards', '左侧三张卡', () => {
      const ic = icosOf(t('icons'), ['wall', 'plant', 'lamp'])
      const ink = pcol(o, 'cardInk', '卡片标题色', INK)
      items(t('cards'), 3)
        .map(two)
        .forEach(([h, s], i) => {
          const y = Y09[i]
          slide(g, kAt(o, 0.12, i, 0.12, 0.5), -d.s(8), 0, () => {
            card(g, d.x(3.6), d.y(y), d.S * 40.2, d.S * 29.5, 2.8, 'white', '#F3F4F8')
            const my = d.y(y + 14.75)
            const c = g.c
            const s4 = d.s(4.2)
            c.save()
            c.beginPath()
            rrSub(c, d.x(11) - s4, my - s4, s4 * 2, s4 * 2, d.s(1.4))
            const lg = c.createLinearGradient(0, my - s4, 0, my + s4)
            lg.addColorStop(0, '#6A92DA')
            lg.addColorStop(1, o.a)
            c.fillStyle = lg
            c.fill()
            c.restore()
            tico(g, ic[i], d.x(11), my, 2.6, W)
            line(g, h, d.x(18.3), my - d.s(3.6), HEI(4.8, ink, 800, { align: 'left', maxW: d.S * 24 }))
            line(g, s, d.x(18.3), my + d.s(4.2), HEI(3.3, '#3B4252', 500, { align: 'left', maxW: d.S * 24 }))
          })
        })
    })
    mod(o, 'bar', '底部通栏', () => {
      slide(g, kAt(o, 0.5, 0, 0, 0.55), 0, d.s(6), () => {
        card(g, d.x(3.6), d.y(124), d.S * 93, d.S * 30, 2.8, 'glass', pcol(o, 'barCol', '通栏颜色', 'rgba(26,48,78,0.78)'))
        tico(g, 'target', d.x(14.3), d.y(139), 5.6, W, { lw: 0.16 })
        line(g, t('bar'), d.x(25.9), d.y(133.4), HEI(7, W, 800, { align: 'left', maxW: d.S * 68 }))
        line(g, t('barSub'), d.x(25.9), d.y(145.4), HEI(4.6, 'rgba(255,255,255,0.9)', 500, { align: 'left', maxW: d.S * 68 }))
      })
    })
  }
})
