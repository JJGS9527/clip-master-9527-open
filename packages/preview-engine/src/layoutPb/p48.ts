/**
 * 排版 · 口播出镜 P48（「排版参考1/排版2/短视频模板创意拼贴合集.png」：16 款口播布局，浅蓝 / 深灰 / 暖白 / 晚霞底，
 * 圆形 / 圆角人像 + 配图、手写字、笔刷、拍立得、VS 对比、投票、结尾互动）。
 * 图集每张卡左上角的「NN/16」页码是图集自己的，不画。
 *
 * 版面：每格放大 2 倍（_tmp_pb/p48/cNN.png，kb48/boxes48.json 量的框），量法见 talkKit.ts。
 * 这 16 张都比 9:16 略宽：9:16 下按宽撑满，多出来的高按 gy 插缝（人像格写 stretch 'y' 跟着变高）；横屏 / 方屏是居中一栏。
 * 背景虚化：09 / 12 = 人像格画面放大糊开铺底，05 = 第一张配图糊开铺底（blurBack）。
 */
import { clamp, rgba } from '../stickerPack/kit'
import { brushBlock, dBulb, dPlane, dSmile, doodle, line, swash } from './els'
import {
  HEI,
  type BM,
  type Glyph,
  type O,
  ap,
  bc,
  bcircle,
  blurBack,
  bob,
  burst,
  cellBox,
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
  talk
} from './talkKit'
import {
  HAND,
  MARK,
  arrowLine,
  arrowQ,
  block,
  brushTag,
  bubble,
  checkDisc,
  checkMark,
  desat,
  disc,
  face,
  frames,
  gradLine,
  heartO,
  matRing,
  paper,
  quoteMk,
  shade,
  sketchRing,
  soundWave,
  tall,
  tape,
  tilt,
  trail,
  widest
} from './talkB2'

/** 一团柔光：参考坐标 (rx, ry)、半径 rr（参考像素） */
function glow(o: O, B: BM, rx: number, ry: number, rr: number, col: string, a: number): void {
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

/**
 * 横屏 / 方屏里整体平移的一组：锚点 ax（参考 x）照旧按 B.x 落位，别的点相对锚点按 B.d 偏移（fx / gx 拉开时这一组不散开）。
 * 这几款版面比 9:16 矮，9:16 里 B.x 是纯比例换算，和直接写 B.x 一样
 */
function near(B: BM, ax: number): BM {
  const x = (rx: number): number => B.x(ax) + B.d(rx - ax)
  return { ...B, x, p: (rx, ry) => [x(rx), B.y(ry)] }
}

// ═══════════════════════════════════════════════════════════════════
// 01 话题圆框：浅蓝紫底 + 大圆人像（白环 + 右上蓝紫泡泡）+ 斜放「今天聊的话题」蓝胶囊 + 白底两行标题 + 三条蓝勾
// + 右下斜放配图 + 蓝弯箭头（c01，504 × 796）
// ═══════════════════════════════════════════════════════════════════

const ROW01 = [612, 663, 715]

talk({
  id: 'p48-topic-circle',
  name: '圆形人像·话题标签·执行力清单',
  board: {
    W: 504,
    H: 796,
    gy: [[0, 1], [578, 1], [796, 1]],
    // 横屏 / 方屏：位置横向拉开到 2 倍（大圆人像居中不变，话题胶囊 / 标题 / 清单往左、斜放配图往右走；泡泡跟着大圆）
    wide: { fx: 2 }
  },
  texts: [
    ['tag', '话题标签', '今天聊的话题'],
    ['t1', '标题第一行', '如何提升'],
    ['t2', '标题第二行', '自己的执行力？'],
    ['items', '清单（| 分隔）', '设定明确目标|拆解具体步骤|建立反馈机制']
  ],
  rounds: [['roundSub', '配图圆角', 3.0]],
  cells: [bcircle(244, 252, 366, face()), bc(297, 557, 190, 200, { roundKey: 'roundSub', rotate: -7.5 })],
  under: (o, B, g) => {
    lightBg(o, B, [[440, 420, 300, 0.45], [120, 720, 280, 0.5]], '#C3CFFC', '#E6EEFE')
    glow(o, B, 20, 20, 330, pcol(o, 'glowCol', '左上紫光', '#8C9FF8'), 0.55)
    slot(o, g, 1, false, 'mountain')
  },
  over: (o, t, g, B) => {
    const c = o.c
    const blue = pcol(o, 'blueCol', '蓝色', '#4D66F2')
    const ink = pcol(o, 'ink', '字色', '#1E2858')
    mod(o, 'rings', '背景圆圈', () => {
      const [cx, cy] = B.p(244, 252)
      c.save()
      c.globalAlpha *= clamp(ap(o, 0, 0.8) * 1.4, 0, 1)
      c.strokeStyle = 'rgba(255,255,255,0.5)'
      c.lineWidth = Math.max(1, B.d(2))
      c.beginPath()
      c.arc(cx, cy, B.d(236), 0, Math.PI * 2)
      c.stroke()
      c.beginPath()
      c.arc(cx + B.d(30), cy + B.d(40), B.d(300), Math.PI * 0.95, Math.PI * 1.75)
      c.stroke()
      c.restore()
    })
    cellRing(o, g, 0, pcol(o, 'ringCol', '圆环颜色', '#FFFFFF'), B.k(13), ap(o, 0, 0.5), 'rgba(70,90,190,0.28)', B.k(18))
    frames(o, g, B, [1], 3, '#FFFFFF', 'rgba(40,60,140,0.25)')
    mod(o, 'bubble', '蓝紫泡泡', () => {
      // 贴着大圆右上（跟着圆心平移）
      const x = near(B, 244).x(420)
      const y = B.y(126) + bob(o, 3.2, 0, B.d(4))
      const R = B.d(50)
      pop(g, ap(o, 0.15, 0.5), x, y, () => {
        const gr = c.createRadialGradient(x - R * 0.35, y - R * 0.35, R * 0.1, x, y, R)
        gr.addColorStop(0, 'rgba(112,122,244,0.95)')
        gr.addColorStop(1, 'rgba(150,160,250,0.72)')
        c.beginPath()
        c.arc(x, y, R, 0, Math.PI * 2)
        c.fillStyle = gr
        c.fill()
      })
    })
    mod(o, 'tag', '话题胶囊', () =>
      slideIn(g, ap(o, 0.2, 0.5), -B.d(24), () =>
        tilt(g, B.x(160), B.y(428), -3, () => {
          const w = B.d(236)
          const h = B.d(52)
          const gr = c.createLinearGradient(-w / 2, 0, w / 2, 0)
          gr.addColorStop(0, blue)
          gr.addColorStop(1, '#8191F8')
          shade(g, 'rgba(60,80,220,0.35)', B.d(12), B.d(4), () => block(g, -w / 2, -h / 2, w, h, h / 2, gr, 'rgba(255,255,255,0.85)', B.d(2.5)))
          disc(g, -w / 2 + B.d(27), 0, B.d(17), '#FFFFFF')
          glyph(g, 'person', -w / 2 + B.d(27), B.d(1), B.k(11), blue)
          line(g, t('tag'), -w / 2 + B.d(54), B.d(1), HEI(B.k(23), '#FFFFFF', 700, { align: 'left', maxW: w - B.d(70) }))
        })
      )
    )
    mod(o, 'title', '白底标题', () => {
      const ts = HEI(B.k(42), ink, 900, { align: 'left', maxW: B.d(300) })
      rise(g, ap(o, 0.3, 0.55), B.d(16), () =>
        tilt(g, B.x(205), B.y(515), -3, () => {
          const w1 = widest(g, [t('t1')], ts) + B.d(44)
          const w2 = widest(g, [t('t2')], ts) + B.d(44)
          shade(g, 'rgba(50,70,160,0.16)', B.d(14), B.d(4), () => {
            if (t('t1')) block(g, -B.d(152), -B.d(58), w1, B.d(64), B.d(12), '#FFFFFF')
            if (t('t2')) block(g, -B.d(150), -B.d(4), w2, B.d(64), B.d(12), '#FFFFFF')
          })
          line(g, t('t1'), -B.d(130), -B.d(25), ts)
          line(g, t('t2'), -B.d(128), B.d(27), ts)
        })
      )
    })
    mod(o, 'list', '蓝勾清单', () => {
      const ts = HEI(B.k(24), ink, 700, { align: 'left', maxW: B.d(170) })
      listOf(t('items'))
        .slice(0, ROW01.length)
        .forEach((s, i) => {
          const y = B.y(ROW01[i])
          rise(g, ap(o, 0.45 + i * 0.12, 0.45), B.d(12), () => {
            checkDisc(g, B.x(82), y, B.d(14), blue, '#FFFFFF')
            line(g, s, B.x(82) + B.d(28), y + B.d(1), ts)
          })
        })
    })
    mod(o, 'arrow', '蓝箭头', () => arrowLine(g, B.x(255), B.y(755), B.x(343), B.y(700), blue, B.d(6), ap(o, 0.8, 0.6)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 02 关键点：深灰底 + 左上圆角人像 + 右边灯泡「关键点」+ 三条深色描边胶囊 + 下方宽配图（白色斜写「每天进步一点点」）（c02，506 × 796）
// ═══════════════════════════════════════════════════════════════════

const ROW02 = [272, 354, 434]

talk({
  id: 'p48-key-pills',
  name: '圆角人像·关键点胶囊·配图手写',
  board: { W: 506, H: 796, gy: [[0, 1], [228, 2], [796, 1]], fx: 1.15 },
  texts: [
    ['head', '小标题', '关键点'],
    ['items', '三条（| 分隔）', '明确目标|分步执行|持续复盘'],
    ['hand', '配图手写', '每天进步一点点']
  ],
  rounds: [
    ['roundMain', '人像圆角', 3.2],
    ['roundSub', '配图圆角', 2.8]
  ],
  cells: [bc(30, 82, 270, 416, tall({ roundKey: 'roundMain' }), 'y'), bc(30, 515, 448, 240, { roundKey: 'roundSub' }, 'x')],
  under: (o, B, g) => {
    navyBg(o, B, [[250, 300, 360, 0.06]], '#181B20', '#121418', '#FFFFFF')
    slot(o, g, 1, true, 'image')
  },
  over: (o, t, g, B) => {
    const yc = pcol(o, 'yCol', '黄色', '#F7D84A')
    frames(o, g, B, [0, 1], 2.5, 'rgba(255,255,255,0.6)', 'rgba(0,0,0,0.45)')
    mod(o, 'head', '关键点', () => {
      const k = ap(o, 0.1, 0.5)
      dBulb(g, B.x(340), B.y(193), B.k(12), yc, k)
      line(g, t('head'), B.x(359), B.y(203), HEI(B.k(36), yc, 900, { align: 'left', maxW: B.d(130) }), k)
      swash(g, B.x(350), B.y(224), B.x(472), B.y(214), yc, ap(o, 0.35, 0.45), B.k(3.4), 0.25)
    })
    mod(o, 'pills', '三条胶囊', () => {
      const ts = HEI(B.k(27), pcol(o, 'ink', '字色', '#FFFFFF'), 800, { align: 'center', maxW: B.d(130) })
      const fill = rgba(pcol(o, 'pillCol', '胶囊颜色', '#30343E'), 0.92)
      listOf(t('items'))
        .slice(0, ROW02.length)
        .forEach((s, i) => {
          const y = B.y(ROW02[i])
          slideIn(g, ap(o, 0.25 + i * 0.12, 0.45), B.d(24), () => {
            shade(g, 'rgba(0,0,0,0.35)', B.d(10), B.d(3), () => block(g, B.x(328), y - B.d(31), B.d(150), B.d(62), B.d(20), fill, 'rgba(255,255,255,0.34)', B.d(2)))
            line(g, s, B.x(403), y + B.d(1), ts)
          })
        })
    })
    mod(o, 'hand', '配图手写', () => {
      const col = pcol(o, 'handCol', '手写颜色', '#FFFFFF')
      tilt(g, B.x(338), B.y(705), -13, () =>
        line(g, t('hand'), 0, 0, HAND(B.k(33), col, { align: 'center', shadow: 'rgba(0,0,0,0.45)', bold: 0.03, maxW: B.d(260) }), ap(o, 0.55, 0.8))
      )
      const k2 = ap(o, 1.1, 0.4)
      swash(g, B.x(362), B.y(744), B.x(446), B.y(714), col, k2, B.k(2.8), 0.2)
      swash(g, B.x(392), B.y(752), B.x(438), B.y(735), col, k2, B.k(2.2), 0.2)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 03 三图标签：暖白底 + 左边竖人像 + 右列三张配图（左下角白色缺口标签「旅行 / 工作 / 生活」）+ 左下深蓝手写两行（c03，500 × 796）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p48-photo-tabs',
  name: '左侧人像·右侧三图标签·手写',
  board: { W: 500, H: 796, gy: [[0, 1], [330, 2], [796, 1]], fx: 1.15 },
  texts: [
    ['tabs', '三张配图标签（| 分隔）', '旅行|工作|生活'],
    ['l1', '手写第一行', '这就是'],
    ['l2', '手写第二行', '我喜欢的生活方式']
  ],
  rounds: [
    ['roundMain', '人像圆角', 2.6],
    ['roundSub', '配图圆角', 2.6]
  ],
  cells: [
    bc(15, 80, 247, 500, tall({ roundKey: 'roundMain' }), 'y'),
    bc(283, 80, 197, 162, { roundKey: 'roundSub' }, 'x'),
    bc(283, 285, 197, 160, { roundKey: 'roundSub' }, 'xy'),
    bc(283, 488, 197, 162, { roundKey: 'roundSub' }, 'x')
  ],
  under: (o, B, g) => {
    lightBg(o, B, [[120, 660, 260, 0.6]], '#F8F4F3', '#F2EDE9')
    const icons: Glyph[] = ['plane', 'laptop', 'home']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, t, g, B) => {
    const c = o.c
    const ink = pcol(o, 'ink', '字色', '#1F2B4D')
    mod(o, 'tabs', '配图标签', () => {
      const tabs = listOf(t('tabs'))
      const fill = pcol(o, 'tabCol', '标签底色', '#F8F4F3')
      const ts = HEI(B.k(23), ink, 800, { align: 'center', maxW: B.d(84) })
        ;[1, 2, 3].forEach((ci, j) => {
          const q = cellBox(o, ci)
          if (!q || !tabs[j]) return
          const x = q[0]
          const yb = q[1] + q[3]
          const w = B.d(97)
          const r = B.d(14)
          const y0 = yb - B.d(20)
          rise(g, ap(o, 0.3 + j * 0.12, 0.45), B.d(8), () => {
            c.save()
            c.beginPath()
            c.moveTo(x - B.d(2), y0)
            c.lineTo(x + w - r, y0)
            c.arcTo(x + w, y0, x + w, y0 + r, r)
            c.lineTo(x + w, yb + B.d(24))
            c.lineTo(x - B.d(2), yb + B.d(24))
            c.closePath()
            c.fillStyle = fill
            c.fill()
            c.restore()
            line(g, tabs[j], x + w / 2, yb + B.d(2), ts)
          })
        })
    })
    mod(o, 'hand', '手写字', () => {
      const k = ap(o, 0.5, 0.8)
      const ts = HAND(B.k(33), ink, { align: 'left', bold: 0.02, maxW: B.d(240) })
      tilt(g, B.x(150), B.y(684), -4, () => {
        line(g, t('l1'), -B.d(122), -B.d(21), ts, k)
        line(g, t('l2'), -B.d(122), B.d(19), ts, clamp(k * 1.6 - 0.45, 0, 1))
      })
      swash(g, B.x(88), B.y(750), B.x(240), B.y(737), pcol(o, 'lineCol', '下划线颜色', '#F2C35A'), ap(o, 1.05, 0.45), B.k(4), 0.2)
      heartO(g, B.x(268), B.y(727), B.d(9), ink, B.d(2.4), -10, ap(o, 1.2, 0.4))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 04 金句：深灰底 + 黄引号 + 白色斜写两行金句（绿→黄细线）+ 右下圆角人像 + 左边三颗白圆图标（右上小绿勾）+ 左下手写 + 笑脸（c04，506 × 796）
// ═══════════════════════════════════════════════════════════════════

const ROW04 = [340, 437, 543]
const ICO04: Array<'heart' | 'leaf' | 'star'> = ['heart', 'leaf', 'star']

talk({
  id: 'p48-quote-checks',
  name: '金句引号·右侧人像·三条图标',
  board: { W: 506, H: 796, gy: [[0, 1], [300, 2], [796, 1]], fx: 1.1 },
  texts: [
    ['q1', '金句第一行', '真正的成长'],
    ['q2', '金句第二行', '是学会与自己和解'],
    ['items', '三条（| 分隔）', '接受情绪|保持节奏|相信自己'],
    ['h1', '手写第一行', '你已经'],
    ['h2', '手写第二行', '做得很好了']
  ],
  rounds: [['roundMain', '人像圆角', 3.4]],
  cells: [bc(218, 208, 260, 432, tall({ roundKey: 'roundMain' }), 'y')],
  under: (o, B) => navyBg(o, B, [[300, 380, 320, 0.05]], '#15191C', '#111416', '#FFFFFF'),
  over: (o, t, g, B) => {
    const yc = pcol(o, 'yCol', '引号黄', '#F2D54A')
    const gc = pcol(o, 'gCol', '线条绿', '#6FBF5E')
    const ink = pcol(o, 'ink', '字色', '#FFFFFF')
    cellRing(o, g, 0, 'rgba(255,255,255,0.78)', B.k(2.5), ap(o, 0, 0.5), 'rgba(0,0,0,0.4)', B.k(8))
    mod(o, 'quote', '金句', () => {
      const k = ap(o, 0.05, 0.8)
      quoteMk(g, B.x(60), B.y(112), B.d(22), yc, true, ap(o, 0, 0.45))
      gradLine(g, B.x(100), B.y(106), B.x(232), B.y(86), gc, yc, B.d(3), ap(o, 0.15, 0.5), -0.04)
      const ts = HAND(B.k(37), ink, { align: 'center', bold: 0.045, shadow: 'rgba(0,0,0,0.3)', maxW: B.d(330) })
      tilt(g, B.x(168), B.y(147), -11, () => line(g, t('q1'), 0, 0, ts, k))
      tilt(g, B.x(262), B.y(190), -8.5, () => line(g, t('q2'), 0, 0, ts, clamp(k * 1.6 - 0.5, 0, 1)))
      gradLine(g, B.x(245), B.y(224), B.x(410), B.y(188), gc, '#DDE79A', B.d(3.5), ap(o, 0.7, 0.5), 0.03)
      quoteMk(g, B.x(446), B.y(172), B.d(17), pcol(o, 'q2Col', '后引号颜色', '#DCE89A'), false, ap(o, 0.8, 0.4))
    })
    mod(o, 'list', '三条图标', () => {
      const ts = HEI(B.k(25), ink, 800, { align: 'left', maxW: B.d(110) })
      const tc = pcol(o, 'iconCol', '图标颜色', '#259C8A')
      listOf(t('items'))
        .slice(0, ROW04.length)
        .forEach((s, i) => {
          const y = B.y(ROW04[i])
          const x = B.x(58)
          rise(g, ap(o, 0.35 + i * 0.12, 0.45), B.d(12), () => {
            shade(g, 'rgba(0,0,0,0.3)', B.d(8), B.d(2), () => disc(g, x, y, B.d(30), '#FFFFFF'))
            const kind = ICO04[i % ICO04.length]
            if (kind === 'leaf') glyph(g, 'leaf', x, y, B.k(16), tc, { lw: B.k(3.2) })
            else fillIco(g, kind, x, y, B.k(kind === 'heart' ? 16 : 17), tc)
            checkMark(g, B.x(86), y - B.d(27), B.d(8), '#7CC66E', B.d(2.4))
            line(g, s, B.x(105), y + B.d(1), ts)
          })
        })
    })
    mod(o, 'hand', '手写字', () => {
      const k = ap(o, 0.7, 0.8)
      const ts = HAND(B.k(32), ink, { align: 'left', bold: 0.025, maxW: B.d(200) })
      tilt(g, B.x(140), B.y(683), -8, () => {
        line(g, t('h1'), -B.d(75), -B.d(20), ts, k)
        line(g, t('h2'), -B.d(72), B.d(20), ts, clamp(k * 1.6 - 0.5, 0, 1))
      })
      swash(g, B.x(86), B.y(747), B.x(226), B.y(718), ink, ap(o, 1.2, 0.4), B.k(3), 0.2)
      dSmile(g, B.x(258), B.y(712), B.k(13), ink, ap(o, 1.3, 0.4))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 05 拍立得：第一张配图糊开铺底 + 左上大相纸（口播，米色纸边）+ 右边两张小相纸（配图）+ 胶带 + 白色手写两行 + 打圈纸飞机（c05，504 × 740）
// ═══════════════════════════════════════════════════════════════════

/** 纸飞机那道线（打一个小圈）：参考像素 */
const PLANE05: Array<[number, number]> = [
  [210, 545],
  [250, 547],
  [290, 537],
  [326, 518],
  [346, 502],
  [356, 489],
  [350, 480],
  [340, 486],
  [342, 498],
  [353, 503],
  [367, 496],
  [384, 485],
  [395, 478]
]

talk({
  id: 'p48-polaroid-trip',
  name: '拍立得拼贴·手写·纸飞机',
  board: {
    W: 504,
    H: 740,
    gy: [[0, 1], [440, 1], [740, 1]],
    // 横屏 / 方屏：位置横向拉开到 1.7 倍（大相纸往左、两张小相纸往右走，胶带跟着各自的相纸；纸飞机的线跟着拉长）
    wide: { fx: 1.7 }
  },
  texts: [
    ['l1', '第一行', '去不同的地方'],
    ['l2', '第二行', '看不同的风景']
  ],
  rounds: [['roundPol', '相纸照片圆角', 0.3]],
  cells: [
    bc(55, 96, 238, 300, face({ rotate: -4.7, roundKey: 'roundPol' })),
    bc(343, 78, 126, 136, { roundKey: 'roundPol', rotate: 8 }),
    bc(353, 239, 110, 158, { roundKey: 'roundPol', rotate: 6 })
  ],
  under: (o, _B, g) => {
    const c = o.c
    const gr = c.createLinearGradient(0, 0, 0, o.h)
    gr.addColorStop(0, '#9DB9DA')
    gr.addColorStop(0.55, '#7E95AE')
    gr.addColorStop(1, '#3E5236')
    c.fillStyle = gr
    c.fillRect(0, 0, o.w, o.h)
    slot(o, g, 1, false, 'mountain')
    slot(o, g, 2, false, 'home')
  },
  over: (o, t, g, B) => {
    const q = cellBox(o, 1)
    if (q) {
      // 第一张配图糊开铺底（取中间一块，避开转角露出来的底色）
      const src: [number, number, number, number] = [q[0] + q[2] * 0.18, q[1] + q[3] * 0.18, q[2] * 0.64, q[3] * 0.64]
      blurBack(o, [0, 1, 2], pnum(o, 'blur', '背景虚化', 1.8, 0, 8, 0.1), pnum(o, 'dim', '背景压暗', 0.12, 0, 0.9, 0.01), '#1A2430', src)
    }
    const k0 = ap(o, 0, 0.4)
    const small = pcol(o, 'matCol2', '小相纸颜色', '#F6F7F9')
    matRing(o, 0, B.d(14), B.d(14), B.d(32), pcol(o, 'matCol', '大相纸颜色', '#EFE6D6'), k0)
    matRing(o, 1, B.d(9), B.d(9), B.d(22), small, k0, [2])
    matRing(o, 2, B.d(8), B.d(8), B.d(22), small, k0)
    mod(o, 'tape', '胶带', () => {
      const k = ap(o, 0.2, 0.4)
      const col = rgba(pcol(o, 'tapeCol', '胶带颜色', '#CDDACE'), 0.62)
      // 各贴在自己那张相纸上（跟着相纸中心平移）
      tape(g, near(B, 174).x(86), B.y(80), B.d(64), B.d(22), -24, col, k)
      tape(g, near(B, 406).x(420), B.y(68), B.d(46), B.d(18), 18, col, k)
      tape(g, near(B, 408).x(416), B.y(232), B.d(48), B.d(18), -6, col, k)
    })
    mod(o, 'text', '两行字', () => {
      const k = ap(o, 0.35, 0.8)
      const ts = MARK(B.k(34), pcol(o, 'ink', '字色', '#FFFFFF'), { align: 'left', shadow: 'rgba(0,0,0,0.35)', maxW: B.d(260) })
      tilt(g, B.x(190), B.y(490), -4, () => {
        line(g, t('l1'), -B.d(105), -B.d(21), ts, k)
        line(g, t('l2'), -B.d(105), B.d(21), ts, clamp(k * 1.6 - 0.5, 0, 1))
      })
    })
    mod(o, 'plane', '纸飞机', () => {
      const col = pcol(o, 'planeCol', '纸飞机颜色', '#FFFFFF')
      // 线和纸飞机是一组（横屏拉开时整体平移，小圈不被拉扁）
      const P = near(B, 300)
      trail(
        g,
        PLANE05.map(([x, y]): [number, number] => [P.x(x), B.y(y)]),
        col,
        B.d(2.6),
        ap(o, 0.8, 0.9)
      )
      dPlane(g, P.x(406), B.y(470), B.k(17), col, ap(o, 1.5, 0.4), -5)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 06 VS 对比：浅灰底 + 上方圆形人像 + 「VS」深色圆 + 左右两张白卡（顶上配图 + 灰 / 绿标签 + 空心圈 / 绿勾三条）（c06，506 × 740）
// ═══════════════════════════════════════════════════════════════════

const ROW06 = [568, 618, 666]

talk({
  id: 'p48-vs-cards',
  name: '圆形人像·VS·低效高效对比',
  board: { W: 506, H: 740, gy: [[0, 1], [540, 1], [740, 1]], fx: 1.2 },
  texts: [
    ['vs', '中间字', 'VS'],
    ['l', '左标签', '低效工作'],
    ['r', '右标签', '高效工作'],
    ['li', '左边三条（| 分隔）', '容易分心|任务堆积|缺乏规划'],
    ['ri', '右边三条（| 分隔）', '专注当下|拆解任务|按时完成']
  ],
  cells: [bcircle(247, 157, 230, face()), { ...bc(37, 323, 205, 140, {}, 'x'), corners: [14, 14, 0, 0] }, { ...bc(262, 323, 205, 140, {}, 'x'), corners: [14, 14, 0, 0] }],
  under: (o, B, g) => {
    lightBg(o, B, [[250, 160, 280, 0.6]], '#EFF1EF', '#EAEFE9')
      // 两张白卡（配图压在卡顶）
      ;[37, 262].forEach((x) =>
        shade(g, 'rgba(40,60,50,0.1)', B.d(14), B.d(4), () => block(g, B.x(x), B.y(323), B.x(x + 205) - B.x(x), B.y(700) - B.y(323), B.d(14), '#FFFFFF'))
      )
    slot(o, g, 1, false, 'laptop')
    slot(o, g, 2, false, 'laptop')
  },
  over: (o, t, g, B) => {
    cellRing(o, g, 0, '#FFFFFF', B.k(5), ap(o, 0, 0.5), 'rgba(0,0,0,0.12)', B.k(10))
    desat(o, 1, pnum(o, 'gray', '左图去色', 0.35, 0, 1, 0.01))
    mod(o, 'leaf', '小叶子', () => {
      const k = ap(o, 0.3, 0.5)
      doodle(g, 'sprig', B.x(92), B.y(168), B.k(20), '#93D2AE', k)
      doodle(g, 'sprig', B.x(418), B.y(106), B.k(20), '#93D2AE', k)
    })
    mod(o, 'vs', 'VS 圆', () =>
      pop(g, ap(o, 0.15, 0.45), B.x(250), B.y(295), () =>
        disc(g, B.x(250), B.y(295), B.d(37), pcol(o, 'vsCol', 'VS 底色', '#23292F'), t('vs'), HEI(B.k(30), '#FFFFFF', 900), '#FFFFFF', B.d(4))
      )
    )
    const sides: Array<[number, string, string, string, boolean]> = [
      [37, 'l', 'li', pcol(o, 'lCol', '左边颜色', '#707E82'), false],
      [262, 'r', 'ri', pcol(o, 'rCol', '右边颜色', '#159E5E'), true]
    ]
    mod(o, 'tags', '标签', () =>
      sides.forEach(([x0, key, , col], j) => {
        const a = B.x(x0 + 25)
        const b = B.x(x0 + 181)
        rise(g, ap(o, 0.25 + j * 0.1, 0.45), B.d(10), () => {
          block(g, a, B.y(475), b - a, B.d(48), B.d(12), col)
          line(g, t(key), (a + b) / 2, B.y(499), HEI(B.k(25), '#FFFFFF', 800, { align: 'center', maxW: B.d(140) }))
        })
      })
    )
    mod(o, 'lists', '三条', () =>
      sides.forEach(([x0, , key, col, good], j) => {
        const ink = good ? pcol(o, 'rInk', '右边字色', '#2A9A57') : pcol(o, 'lInk', '左边字色', '#5D6268')
        const rc = good ? col : '#B9BEC4'
        listOf(t(key))
          .slice(0, ROW06.length)
          .forEach((s, i) => {
            const y = B.y(ROW06[i])
            const x = B.x(x0 + 43)
            rise(g, ap(o, 0.4 + i * 0.1 + j * 0.05, 0.45), B.d(10), () => {
              disc(g, x, y, B.d(11), 'rgba(0,0,0,0)', '', undefined, rc, B.d(2.2))
              if (good) checkMark(g, x + B.d(1), y, B.d(9), rc, B.d(2.6))
              line(g, s, B.x(x0 + 71), y + B.d(1), HEI(B.k(23), ink, good ? 700 : 600, { align: 'left', maxW: B.d(125) }))
            })
          })
      })
    )
  }
})

// ═══════════════════════════════════════════════════════════════════
// 07 小确幸：暗色夜景底（暖色虚光点）+ 左上圆形人像（手绘双圈）+ 白 / 黄斜写标题 + 黄弯箭头 + 左列三张配图、右边白字 + 细线（c07，500 × 740）
// ═══════════════════════════════════════════════════════════════════

const ROW07 = [329, 456, 583]
/** 背后那条糊掉的街上的光点：[参考 x, 参考 y, 半径, 浓度] */
const BOKEH07: Array<[number, number, number, number]> = [
  [300, 40, 26, 0.3],
  [385, 92, 18, 0.36],
  [458, 58, 30, 0.32],
  [472, 172, 20, 0.26],
  [338, 300, 16, 0.2],
  [442, 332, 24, 0.24],
  [484, 452, 18, 0.26],
  [306, 470, 14, 0.18],
  [458, 560, 26, 0.22],
  [352, 642, 18, 0.2],
  [474, 702, 28, 0.24],
  [18, 300, 16, 0.16]
]

talk({
  id: 'p48-little-joys',
  name: '圆形人像·小确幸·三图清单',
  board: { W: 500, H: 740, gy: [[0, 1], [312, 1], [740, 1]], fx: 1.15 },
  texts: [
    ['t1', '标题第一行', '生活中'],
    ['t2', '标题第二行（黄）', '那些小确幸'],
    ['items', '三条（| 分隔）', '一杯好咖啡|一场日落|一本好书']
  ],
  rounds: [['roundSub', '配图圆角', 2.4]],
  cells: [bcircle(128, 190, 206, face()), ...ROW07.map((y) => bc(33, y, 225, 112, { roundKey: 'roundSub' }, 'x'))],
  under: (o, B, g) => {
    navyBg(o, B, [[420, 120, 220, 0.1], [80, 640, 260, 0.06]], '#1A1D21', '#241D16', '#F2B860')
    const lights = pcol(o, 'lightCol', '光点颜色', '#F6C46A')
    BOKEH07.forEach(([x, y, r, a]) => glow(o, B, x, y, r, lights, a))
    const icons: Glyph[] = ['cup', 'sun', 'book']
    icons.forEach((ic, j) => slot(o, g, j + 1, true, ic))
  },
  over: (o, t, g, B) => {
    const yc = pcol(o, 'yCol', '黄色', '#F5D33C')
    const ink = pcol(o, 'ink', '字色', '#FFFFFF')
    const q0 = o.cells[0]
    cellRing(o, g, 0, '#FFFFFF', B.k(3.5), ap(o, 0, 0.5), 'rgba(0,0,0,0.35)', B.k(8))
    if (q0) sketchRing(g, q0.x + q0.w / 2, q0.y + q0.h / 2, q0.w / 2 + B.d(7), '#FFFFFF', B.d(2.2), ap(o, 0.1, 0.8))
    frames(o, g, B, [1, 2, 3], 3, 'rgba(255,255,255,0.92)', 'rgba(0,0,0,0.35)')
    mod(o, 'title', '标题', () => {
      const k = ap(o, 0.15, 0.7)
      tilt(g, B.x(300), B.y(186), -8, () => line(g, t('t1'), 0, 0, HAND(B.k(46), ink, { align: 'center', bold: 0.05, shadow: 'rgba(0,0,0,0.4)', maxW: B.d(200) }), k))
      tilt(g, B.x(336), B.y(236), -8, () =>
        line(g, t('t2'), 0, 0, HAND(B.k(50), yc, { align: 'center', bold: 0.05, shadow: 'rgba(0,0,0,0.4)', maxW: B.d(270) }), clamp(k * 1.6 - 0.5, 0, 1))
      )
      arrowLine(g, B.x(287), B.y(296), B.x(415), B.y(262), yc, B.d(4.4), ap(o, 0.75, 0.55))
    })
    mod(o, 'items', '三条', () => {
      const ts = HEI(B.k(27), ink, 800, { align: 'left', maxW: B.d(170) })
      listOf(t('items'))
        .slice(0, ROW07.length)
        .forEach((s, i) => {
          const y = B.y(ROW07[i] + 58)
          rise(g, ap(o, 0.35 + i * 0.12, 0.45), B.d(10), () => {
            line(g, s, B.x(285), y, ts)
            swash(g, B.x(285), y + B.d(40), B.x(435), y + B.d(34), 'rgba(255,255,255,0.45)', 1, B.k(2.2), 0.1)
          })
        })
      swash(g, B.x(326), B.y(704), B.x(410), B.y(681), ink, ap(o, 0.9, 0.4), B.k(3), 0.2)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 08 实用技巧：浅蓝底 + 右上圆角人像 + 蓝笔刷「3个实用技巧」+ 白条副标题 + 三张半透明白卡（编号圆 + 标题 + 括号说明）+ 底部宽配图 + 蓝弯箭头（c08，506 × 740）
// ═══════════════════════════════════════════════════════════════════

const ROW08 = [250, 368, 485]

talk({
  id: 'p48-tips-rows',
  name: '人像·3个实用技巧·编号卡',
  board: { W: 506, H: 740, gy: [[0, 1], [240, 1], [612, 1], [740, 1]], fx: 1.15 },
  texts: [
    ['tag', '笔刷标题', '3个实用技巧'],
    ['sub', '副标题', '让你的视频更有吸引力'],
    ['items', '三条（| 分隔，每条「标题 说明」）', '开头3秒抓住眼球 （用问题/金句）|善用画面与BGM （增强情绪共鸣）|简洁有力的文案 （少即是多）']
  ],
  rounds: [
    ['roundMain', '人像圆角', 4.0],
    ['roundSub', '配图圆角', 2.8]
  ],
  cells: [bc(258, 25, 220, 207, face({ roundKey: 'roundMain' })), bc(28, 627, 342, 90, { roundKey: 'roundSub' }, 'x')],
  under: (o, B, g) => {
    lightBg(o, B, [[120, 120, 220, 0.7], [440, 520, 260, 0.6]], '#EDF4FE', '#E2ECFA')
    slot(o, g, 1, false, 'waves')
  },
  over: (o, t, g, B) => {
    const ink = pcol(o, 'ink', '字色', '#24305A')
    cellRing(o, g, 0, '#FFFFFF', B.k(4), ap(o, 0, 0.5), 'rgba(40,70,140,0.18)', B.k(10))
    frames(o, g, B, [1], 3, '#FFFFFF', 'rgba(40,70,140,0.18)')
    mod(o, 'rows', '编号卡', () => {
      const cols = [pcol(o, 'n1Col', '第一个编号颜色', '#22B4C6'), pcol(o, 'nCol', '编号颜色', '#3B5CF0')]
      const t1 = HEI(B.k(24), ink, 800, { align: 'left', maxW: B.d(300) })
      const t2 = HEI(B.k(22), pcol(o, 'subInk', '说明字色', '#6B7590'), 600, { align: 'left', maxW: B.d(300) })
      pairsOf(t('items'))
        .slice(0, ROW08.length)
        .forEach(([a, b], i) => {
          const y0 = B.y(ROW08[i])
          rise(g, ap(o, 0.3 + i * 0.12, 0.45), B.d(12), () => {
            shade(g, 'rgba(40,70,140,0.1)', B.d(12), B.d(3), () =>
              block(g, B.x(45), y0, B.x(455) - B.x(45), B.d(105), B.d(16), 'rgba(255,255,255,0.72)', 'rgba(255,255,255,0.95)', B.d(1.5))
            )
            disc(g, B.x(80), y0 + B.d(37), B.d(25), cols[i ? 1 : 0], String(i + 1), HEI(B.k(26), '#FFFFFF', 800))
            line(g, a, B.x(133), y0 + B.d(34), t1)
            if (b) line(g, b, B.x(133), y0 + B.d(74), t2)
          })
        })
    })
    mod(o, 'tag', '笔刷标题', () =>
      brushTag(g, B.x(140), B.y(150), B.d(212), B.d(62), -7, pcol(o, 'tagCol', '笔刷颜色', '#80BAF7'), t('tag'), HEI(B.k(37), ink, 900), ap(o, 0.05, 0.55), 4)
    )
    mod(o, 'sub', '副标题', () =>
      rise(g, ap(o, 0.2, 0.5), B.d(12), () =>
        tilt(g, B.x(180), B.y(201), -6, () => {
          shade(g, 'rgba(40,70,140,0.14)', B.d(10), B.d(3), () => block(g, -B.d(135), -B.d(25), B.d(270), B.d(50), B.d(10), '#FFFFFF'))
          line(g, t('sub'), 0, B.d(1), HEI(B.k(24), ink, 800, { align: 'center', maxW: B.d(250) }))
        })
      )
    )
    mod(o, 'arrow', '弯箭头', () => arrowQ(g, B.x(456), B.y(588), B.x(452), B.y(650), B.x(402), B.y(662), pcol(o, 'arrowCol', '箭头颜色', '#8DB4EE'), B.d(3.4), ap(o, 0.8, 0.6)))
  }
})

// ═══════════════════════════════════════════════════════════════════
// 09 出发：口播画面糊开铺底 + 左边竖条口播 + 右边深色玻璃面板（标题 + 黄白下划线 + 四个定位圆 + 弯箭头）+ 左下「下一站」（c09，504 × 738）
// ═══════════════════════════════════════════════════════════════════

const ROW09 = [268, 343, 418, 493]

talk({
  id: 'p48-route-list',
  name: '竖条口播·出发·定位清单',
  board: { W: 504, H: 738, gy: [[0, 1], [232, 2], [738, 1]] },
  texts: [
    ['t1', '标题', '出发'],
    ['t2', '副标题', '去看更大的世界'],
    ['items', '四站（| 分隔）', '山川|湖泊|城市|海边'],
    ['foot', '底部一行', '下一站 · 未知']
  ],
  cells: [{ ...bc(25, 95, 207, 515, tall(), 'y'), corners: [16, 0, 0, 16] }],
  under: (o, B) => navyBg(o, B, [[100, 150, 260, 0.25]], '#1D4C78', '#14222A', '#7FB0E0'),
  over: (o, t, g, B) => {
    const c = o.c
    const ink = pcol(o, 'ink', '字色', '#FFFFFF')
    blurBack(o, [0], pnum(o, 'blur', '背景虚化', 3.2, 0, 8, 0.1), pnum(o, 'dim', '背景压暗', 0.25, 0, 0.9, 0.01), '#0F1A26', cellBox(o, 0))
    mod(o, 'panel', '右边深色面板', () => {
      const x = B.x(232)
      c.save()
      c.globalAlpha *= clamp(ap(o, 0, 0.5) * 1.4, 0, 1)
      c.fillStyle = rgba(pcol(o, 'panelCol', '面板颜色', '#101C2A'), 0.66)
      c.fillRect(x, 0, o.w - x, o.h)
      c.restore()
    })
    cellRing(o, g, 0, 'rgba(255,255,255,0.55)', B.k(2), ap(o, 0, 0.5))
    mod(o, 'title', '标题', () => {
      rise(g, ap(o, 0.1, 0.6), B.d(14), () => {
        line(g, t('t1'), B.x(265), B.y(100), HEI(B.k(42), ink, 900, { align: 'left', maxW: B.d(220) }))
        tilt(g, B.x(265), B.y(150), -3, () => line(g, t('t2'), 0, 0, HEI(B.k(31), ink, 800, { align: 'left', maxW: B.d(220) })))
      })
      const k2 = ap(o, 0.45, 0.5)
      swash(g, B.x(266), B.y(197), B.x(410), B.y(189), pcol(o, 'yCol', '黄色', '#F2D23C'), k2, B.k(3.6), 0.2)
      swash(g, B.x(300), B.y(207), B.x(472), B.y(203), 'rgba(255,255,255,0.75)', k2, B.k(2), 0.1)
    })
    mod(o, 'list', '定位清单', () => {
      const ts = HEI(B.k(26), ink, 700, { align: 'left', maxW: B.d(130) })
      const green = pcol(o, 'pinCol', '定位颜色', '#2FBF84')
      listOf(t('items'))
        .slice(0, ROW09.length)
        .forEach((s, i) => {
          const y = B.y(ROW09[i])
          const x = B.x(295)
          rise(g, ap(o, 0.3 + i * 0.1, 0.45), B.d(10), () => {
            disc(g, x, y, B.d(27), 'rgba(30,44,56,0.85)', '', undefined, 'rgba(90,200,170,0.4)', B.d(2))
            fillIco(g, 'pin', x, y, B.k(15), i % 2 ? '#FFFFFF' : green)
            line(g, s, B.x(335), y + B.d(1), ts)
          })
        })
    })
    mod(o, 'arrow', '弯箭头', () => arrowLine(g, B.x(350), B.y(634), B.x(426), B.y(596), ink, B.d(3.4), ap(o, 0.8, 0.5)))
    mod(o, 'foot', '底部一行', () =>
      rise(g, ap(o, 0.6, 0.5), B.d(10), () => {
        fillIco(g, 'pin', B.x(48), B.y(660), B.k(17), ink)
        line(g, t('foot'), B.x(80), B.y(662), HEI(B.k(27), ink, 700, { align: 'left', maxW: B.d(300) }))
      })
    )
  }
})

// ═══════════════════════════════════════════════════════════════════
// 10 自我介绍：深色底 + 大圆人像（细白环 + 黄色绕线）+ 斜放米白标签「大家好，我是XXX」+ 两行手写感白字 + 三个描边话题胶囊 + 声波 + 右上 REC（c10，506 × 738）
// ═══════════════════════════════════════════════════════════════════

const WAVE10 = [10, 18, 30, 20, 40, 26, 50, 32, 22, 38, 24, 14, 8]
const X10 = [60, 195, 330]
const TAG10: Glyph[] = ['heart', 'home', 'flower']

talk({
  id: 'p48-hello-rec',
  name: '大圆人像·自我介绍·话题胶囊·声波',
  board: { W: 506, H: 738, gy: [[0, 1], [574, 1], [738, 1]] },
  texts: [
    ['hi', '自我介绍', '大家好，我是XXX'],
    ['l1', '第一行', '今天和大家分享'],
    ['l2', '第二行', '我最近的学习和生活~'],
    ['tags', '三个话题（| 分隔）', '学习|生活|成长'],
    ['rec', '右上角标', 'REC']
  ],
  cells: [bcircle(243, 266, 402, face())],
  under: (o, B) => navyBg(o, B, [[250, 260, 320, 0.07]], '#14171F', '#101318', '#FFFFFF'),
  over: (o, t, g, B) => {
    const c = o.c
    const ink = pcol(o, 'ink', '字色', '#FFFFFF')
    const yc = pcol(o, 'yCol', '黄色', '#F2CF3A')
    const q0 = o.cells[0]
    cellRing(o, g, 0, 'rgba(255,255,255,0.85)', B.k(3), ap(o, 0, 0.5))
    mod(o, 'loops', '黄色绕线', () => {
      if (!q0) return
      const cx = q0.x + q0.w / 2
      const cy = q0.y + q0.h / 2
      const R = q0.w / 2
      const k = ap(o, 0.3, 0.7)
      if (k <= 0) return
      c.save()
      c.lineCap = 'round'
      c.strokeStyle = yc
      c.lineWidth = B.d(3.2)
      c.beginPath()
      c.arc(cx, cy, R + B.d(10), -0.12 * Math.PI, (-0.12 + 0.36 * k) * Math.PI)
      c.stroke()
      c.lineWidth = B.d(2.2)
      c.beginPath()
      c.arc(cx + B.d(4), cy - B.d(4), R + B.d(20), -0.06 * Math.PI, (-0.06 + 0.22 * k) * Math.PI)
      c.stroke()
      c.strokeStyle = '#4C7FE0'
      c.lineWidth = B.d(2.6)
      c.beginPath()
      c.arc(cx, cy, R - B.d(12), 0.22 * Math.PI, (0.22 + 0.08 * k) * Math.PI)
      c.stroke()
      c.restore()
    })
    mod(o, 'hi', '自我介绍', () =>
      pop(g, ap(o, 0.15, 0.5), B.x(235), B.y(403), () =>
        tilt(g, B.x(235), B.y(403), -6, () => {
          shade(g, 'rgba(0,0,0,0.35)', B.d(14), B.d(4), () => block(g, -B.d(176), -B.d(46), B.d(352), B.d(92), B.d(14), pcol(o, 'cardCol', '标签底色', '#F7F1E4')))
          brushBlock(g, -B.d(186), -B.d(40), B.d(48), B.d(34), rgba(yc, 0.85), 1, 6)
          line(g, t('hi'), B.d(6), B.d(2), HEI(B.k(37), pcol(o, 'hiCol', '标签字色', '#2350C2'), 900, { align: 'center', maxW: B.d(310) }))
        })
      )
    )
    mod(o, 'lines', '两行字', () => {
      const k = ap(o, 0.35, 0.8)
      const ts = MARK(B.k(25), ink, { align: 'left', maxW: B.d(290) })
      tilt(g, B.x(247), B.y(511), -4, () => {
        line(g, t('l1'), -B.d(127), -B.d(19), ts, k)
        line(g, t('l2'), -B.d(127), B.d(20), ts, clamp(k * 1.6 - 0.5, 0, 1))
      })
      swash(g, B.x(200), B.y(562), B.x(356), B.y(550), yc, ap(o, 0.9, 0.4), B.k(3.2), 0.2)
    })
    mod(o, 'tags', '话题胶囊', () => {
      const ts = HEI(B.k(25), ink, 800, { align: 'left', maxW: B.d(70) })
      listOf(t('tags'))
        .slice(0, X10.length)
        .forEach((s, i) => {
          const x0 = B.x(X10[i])
          const w = B.d(122)
          const y = B.y(611)
          pop(g, ap(o, 0.5 + i * 0.1, 0.4), x0 + w / 2, y, () => {
            block(g, x0, y - B.d(29), w, B.d(58), B.d(29), 'rgba(255,255,255,0.05)', 'rgba(255,255,255,0.4)', B.d(2))
            const ic = TAG10[i]
            if (ic === 'heart') fillIco(g, 'heart', x0 + B.d(33), y, B.k(14), pcol(o, 'heartCol', '爱心颜色', '#F6525F'))
            else glyph(g, ic, x0 + B.d(33), y, B.k(13), i === 1 ? '#8FD6B0' : '#FFFFFF', { lw: B.k(2.6) })
            line(g, s, x0 + B.d(55), y + B.d(1), ts)
          })
        })
    })
    mod(o, 'wave', '声波', () => {
      const k = ap(o, 0.6, 0.6)
      if (k <= 0) return
      const y = B.y(685)
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      c.strokeStyle = 'rgba(255,255,255,0.45)'
      c.lineWidth = Math.max(1, B.d(2))
      c.beginPath()
      c.moveTo(B.x(58), y)
      c.lineTo(B.x(188), y)
      c.moveTo(B.x(316), y)
      c.lineTo(B.x(450), y)
      c.stroke()
      c.restore()
      soundWave(
        g,
        B.x(252),
        y,
        WAVE10.map((h) => B.d(h)),
        B.d(8.5),
        B.d(3.4),
        ink,
        k
      )
    })
    mod(o, 'rec', '录制角标', () => {
      const k = ap(o, 0, 0.4)
      if (k <= 0 || !t('rec')) return
      const blink = o.thumb ? 1 : 0.45 + 0.55 * Math.abs(Math.sin(o.t * Math.PI))
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1) * blink
      disc(g, B.x(424), B.y(40), B.d(8), pcol(o, 'recCol', '圆点颜色', '#F0585E'))
      c.restore()
      line(g, t('rec'), B.x(437), B.y(41), HEI(B.k(22), ink, 800, { align: 'left', maxW: B.d(60) }), k)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 11 胶片：浅蓝白底 + 左边竖长口播（左侧蓝色胶片孔条）+ 白色手写两行 + 手绘心 + 右列三张配图（c11，500 × 738）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p48-film-strip',
  name: '胶片竖条口播·三张配图',
  board: { W: 500, H: 738, gy: [[0, 1], [300, 2], [738, 1]], fx: 1.15 },
  texts: [
    ['l1', '手写第一行', '记录'],
    ['l2', '手写第二行', '生活的美好']
  ],
  rounds: [
    ['roundMain', '人像圆角', 2.6],
    ['roundSub', '配图圆角', 2.6]
  ],
  cells: [
    bc(45, 68, 220, 612, tall({ roundKey: 'roundMain' }), 'y'),
    bc(275, 70, 192, 165, { roundKey: 'roundSub' }, 'x'),
    bc(275, 247, 192, 163, { roundKey: 'roundSub' }, 'xy'),
    bc(275, 422, 192, 258, { roundKey: 'roundSub' }, 'x')
  ],
  under: (o, B, g) => {
    lightBg(o, B, [[250, 380, 300, 0.5]], '#E6EEF7', '#DCE8F2')
    const icons: Glyph[] = ['sun', 'flower', 'waves']
    icons.forEach((ic, j) => slot(o, g, j + 1, false, ic))
  },
  over: (o, t, g, B) => {
    const c = o.c
    mod(o, 'film', '胶片孔', () => {
      const q = cellBox(o, 0)
      const k = ap(o, 0, 0.5)
      if (!q || k <= 0) return
      const x1 = q[0] - B.d(3)
      const x0 = x1 - B.d(40)
      const n = Math.max(3, Math.round((q[3] - B.d(20)) / B.d(41)))
      const gap = (q[3] - B.d(20)) / n
      c.save()
      c.globalAlpha *= clamp(k * 1.5, 0, 1)
      block(g, x0, q[1], x1 - x0, q[3], B.d(6), pcol(o, 'filmCol', '胶片颜色', '#7398C6'))
      for (let i = 0; i < n; i += 1) {
        const y = q[1] + B.d(10) + gap * (i + 0.5)
        block(g, (x0 + x1) / 2 - B.d(10), y - B.d(10), B.d(20), B.d(20), B.d(4), 'rgba(250,252,255,0.95)')
      }
      c.restore()
    })
    frames(o, g, B, [1, 2, 3], 3, '#FFFFFF', 'rgba(40,70,120,0.18)')
    mod(o, 'hand', '手写字', () => {
      const k = ap(o, 0.2, 0.8)
      const col = pcol(o, 'ink', '字色', '#FFFFFF')
      const ts = HAND(B.k(33), col, { align: 'left', bold: 0.025, shadow: 'rgba(30,50,90,0.35)', maxW: B.d(190) })
      tilt(g, B.x(160), B.y(207), -6, () => {
        line(g, t('l1'), -B.d(84), -B.d(22), ts, k)
        line(g, t('l2'), -B.d(82), B.d(21), ts, clamp(k * 1.6 - 0.5, 0, 1))
      })
      heartO(g, B.x(222), B.y(270), B.d(12), col, B.d(2.6), 8, ap(o, 0.8, 0.4))
      trail(
        g,
        [
          [B.x(218), B.y(290)],
          [B.x(206), B.y(306)],
          [B.x(190), B.y(318)],
          [B.x(178), B.y(326)]
        ],
        col,
        B.d(2.2),
        ap(o, 0.9, 0.4)
      )
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 12 今日金句：口播画面糊开铺底 + 左上大圆角人像（粗白边、微斜）+ 黄色「今日金句」标签 + 斜放米白便签（深蓝两行金句 + 手绘心）（c12，506 × 738）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p48-quote-note',
  name: '异形人像·今日金句便签',
  board: { W: 506, H: 738, gy: [[0, 1], [620, 1], [738, 1]] },
  texts: [
    ['tag', '标签', '今日金句'],
    ['q1', '金句第一行', '“好的生活'],
    ['q2', '金句第二行', '是从热爱开始的”']
  ],
  rounds: [['roundMain', '人像圆角', 12]],
  cells: [bc(6, 97, 318, 350, face({ rotate: -5, roundKey: 'roundMain' }))],
  under: (o, B) => navyBg(o, B, [[380, 600, 260, 0.25]], '#A2A2AE', '#C29A7E', '#F3D9B8'),
  over: (o, t, g, B) => {
    const ink = pcol(o, 'ink', '字色', '#233249')
    blurBack(o, [0], pnum(o, 'blur', '背景虚化', 3.5, 0, 8, 0.1), pnum(o, 'dim', '背景压暗', 0.06, 0, 0.9, 0.01), '#2A2420', cellBox(o, 0))
    cellRing(o, g, 0, rgba(pcol(o, 'ringCol', '人像白边', '#FFFFFF'), 0.9), B.k(12), ap(o, 0, 0.5), 'rgba(0,0,0,0.16)', B.k(12))
    mod(o, 'note', '便签', () => {
      const k = ap(o, 0.2, 0.55)
      const ts = HEI(B.k(31), ink, 900, { align: 'left', maxW: B.d(250) })
      rise(g, k, B.d(18), () =>
        tilt(g, B.x(328), B.y(478), -6, () => {
          paper(g, B.d(297), B.d(236), pcol(o, 'noteCol', '便签颜色', '#FEF8EE'), B.d(6))
          line(g, t('q1'), -B.d(115), -B.d(22), ts, k)
          line(g, t('q2'), -B.d(113), B.d(33), ts, clamp(k * 1.5 - 0.4, 0, 1))
          heartO(g, B.d(104), B.d(80), B.d(14), ink, B.d(2.8), 0, ap(o, 0.8, 0.4))
        })
      )
    })
    mod(o, 'tag', '今日金句标签', () =>
      pop(g, ap(o, 0.35, 0.45), B.x(300), B.y(355), () =>
        tilt(g, B.x(300), B.y(355), -6, () => {
          shade(g, 'rgba(0,0,0,0.2)', B.d(8), B.d(3), () => block(g, -B.d(82), -B.d(30), B.d(164), B.d(60), B.d(3), pcol(o, 'tagCol', '标签颜色', '#F6DE44')))
          line(g, t('tag'), 0, B.d(1), HEI(B.k(33), '#141414', 900, { align: 'center', maxW: B.d(150) }))
        })
      )
    )
  }
})

// ═══════════════════════════════════════════════════════════════════
// 13 三个地方：深色底 + 左上圆角人像 + 右列三张配图 + 「3个地方」（黄 3 + 黄闪线）+ 定位针「让你爱上旅行」+ 黄笔刷两道（c13，504 × 770）
// ═══════════════════════════════════════════════════════════════════

talk({
  id: 'p48-three-places',
  name: '人像三图·3个地方·黄笔刷',
  board: { W: 504, H: 770, gy: [[0, 1], [300, 2], [770, 1]], fx: 1.15 },
  texts: [
    ['l1', '第一行（*包住的字变黄*）', '*3*个地方'],
    ['l2', '第二行', '让你爱上旅行']
  ],
  rounds: [
    ['roundMain', '人像圆角', 4.0],
    ['roundSub', '配图圆角', 3.6]
  ],
  cells: [
    bc(30, 72, 248, 386, tall({ roundKey: 'roundMain' }), 'y'),
    bc(293, 85, 190, 143, { roundKey: 'roundSub' }, 'x'),
    bc(293, 240, 190, 135, { roundKey: 'roundSub' }, 'xy'),
    bc(293, 385, 190, 135, { roundKey: 'roundSub' }, 'x')
  ],
  under: (o, B, g) => {
    navyBg(o, B, [[250, 300, 300, 0.06]], '#0B131B', '#081016', '#FFFFFF')
    const icons: Glyph[] = ['mountain', 'home', 'waves']
    icons.forEach((ic, j) => slot(o, g, j + 1, true, ic))
  },
  over: (o, t, g, B) => {
    const yc = pcol(o, 'yCol', '黄色', '#F5E43F')
    const ink = pcol(o, 'ink', '字色', '#FFFFFF')
    frames(o, g, B, [0, 1, 2, 3], 2.5, 'rgba(255,255,255,0.72)', 'rgba(0,0,0,0.4)')
    mod(o, 'text', '两行字', () => {
      burst(
        g,
        B.x(82),
        B.y(518),
        [
          [-158, B.d(12), B.d(26)],
          [-122, B.d(12), B.d(27)],
          [-88, B.d(12), B.d(22)]
        ],
        yc,
        B.d(4.5),
        ap(o, 0.15, 0.5)
      )
      rise(g, ap(o, 0.2, 0.5), B.d(12), () => line(g, t('l1'), B.x(84), B.y(516), HEI(B.k(38), ink, 900, { align: 'left', accent: yc, maxW: B.d(260) })))
      rise(g, ap(o, 0.3, 0.5), B.d(12), () => {
        fillIco(g, 'pin', B.x(47), B.y(570), B.k(19), ink)
        line(g, t('l2'), B.x(82), B.y(568), HEI(B.k(40), ink, 900, { align: 'left', maxW: B.d(330) }))
      })
      swash(g, B.x(62), B.y(638), B.x(300), B.y(604), yc, ap(o, 0.55, 0.5), B.k(8), 0.12)
      swash(g, B.x(255), B.y(636), B.x(340), B.y(595), yc, ap(o, 0.8, 0.4), B.k(3.6), 0.3)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 14 投票互动：淡紫底 + 左上圆角人像 + 小圆头像 + 紫色提问气泡 + 四条白色选项（空心圈）+ 底部宽配图（白色手写 + 弯箭头）（c14，506 × 770）
// ═══════════════════════════════════════════════════════════════════

const ROW14 = [248, 311, 374, 436]

talk({
  id: 'p48-poll-chat',
  name: '人像·提问气泡·投票选项',
  board: { W: 506, H: 770, gy: [[0, 1], [470, 1], [770, 1]], fx: 1.15 },
  texts: [
    ['q', '提问（| 分行）', '你最想去|哪个地方？'],
    ['opts', '选项（| 分隔）', '海边|山里|城市|其他'],
    ['hand', '配图手写', '一起聊聊吧~']
  ],
  rounds: [
    ['roundMain', '人像圆角', 3.2],
    ['roundSub', '配图圆角', 4.0]
  ],
  cells: [bc(40, 82, 185, 328, tall({ roundKey: 'roundMain' })), bcircle(273, 132, 52, { anim: 'fade' }), bc(30, 488, 448, 200, { roundKey: 'roundSub' }, 'x')],
  under: (o, B, g) => {
    lightBg(o, B, [[420, 60, 200, 0.5], [120, 700, 260, 0.45]], '#DCD8FB', '#E8E5FC')
    slot(o, g, 1, false, 'user')
    slot(o, g, 2, false, 'waves')
  },
  over: (o, t, g, B) => {
    const ink = pcol(o, 'ink', '字色', '#2B2F55')
    const lav = pcol(o, 'lavCol', '主色', '#A3A4F7')
    frames(o, g, B, [0, 2], 4, '#FFFFFF', 'rgba(80,70,160,0.18)')
    cellRing(o, g, 1, '#FFFFFF', B.k(3), ap(o, 0.1, 0.5), 'rgba(80,70,160,0.2)', B.k(6))
    mod(o, 'q', '提问气泡', () => {
      const rows = listOf(t('q')).slice(0, 2)
      const x = B.x(305)
      const y = B.y(85)
      const w = B.x(475) - x
      const h = B.d(110)
      const gr = o.c.createLinearGradient(x, y, x + w, y + h)
      gr.addColorStop(0, '#B9BBFE')
      gr.addColorStop(1, lav)
      slideIn(g, ap(o, 0.15, 0.5), B.d(20), () => {
        shade(g, 'rgba(90,80,200,0.22)', B.d(12), B.d(4), () => bubble(g, x, y, w, h, B.d(22), gr, [x + B.d(2), y + B.d(36), x + B.d(2), y + B.d(62), x - B.d(14), y + B.d(50)]))
        const ts = HEI(B.k(25), '#FFFFFF', 700, { align: 'left', maxW: w - B.d(36) })
        rows.forEach((s, i) => line(g, s, x + B.d(20), y + B.d(40 + i * 40), ts))
      })
    })
    mod(o, 'opts', '投票选项', () => {
      const ts = HEI(B.k(21), ink, 700, { align: 'left', maxW: B.d(160) })
      listOf(t('opts'))
        .slice(0, ROW14.length)
        .forEach((s, i) => {
          const y = B.y(ROW14[i])
          const x0 = B.x(245)
          const w = B.x(478) - x0
          rise(g, ap(o, 0.3 + i * 0.1, 0.45), B.d(10), () => {
            shade(g, 'rgba(90,80,200,0.1)', B.d(10), B.d(3), () => block(g, x0, y - B.d(26), w, B.d(52), B.d(26), 'rgba(255,255,255,0.8)', 'rgba(255,255,255,0.95)', B.d(1.5)))
            disc(g, x0 + B.d(27), y, B.d(12), 'rgba(0,0,0,0)', '', undefined, lav, B.d(2.6))
            line(g, s, x0 + B.d(55), y + B.d(1), ts)
          })
        })
    })
    mod(o, 'hand', '配图手写', () => {
      const col = pcol(o, 'handCol', '手写颜色', '#FFFFFF')
      tilt(g, B.x(298), B.y(600), -8, () =>
        line(g, t('hand'), 0, 0, HAND(B.k(38), col, { align: 'center', bold: 0.03, shadow: 'rgba(30,40,90,0.4)', maxW: B.d(300) }), ap(o, 0.5, 0.8))
      )
      arrowLine(g, B.x(346), B.y(656), B.x(430), B.y(617), col, B.d(3.2), ap(o, 1.0, 0.5))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 15 生活态度：浅粉底 + 右边贴顶的大口播 + 左边三行深蓝标题（小心 + 蓝下划线）+ 三条线稿图标 + 底部宽配图（白色手写「未来可期」+ 纸飞机）（c15，500 × 770）
// ═══════════════════════════════════════════════════════════════════

const ROW15 = [328, 400, 470]
const ICO15: Glyph[] = ['target', 'flag', 'sprout']

talk({
  id: 'p48-attitude',
  name: '右侧口播·坚持清单·底部配图',
  board: { W: 500, H: 770, gy: [[0, 1], [300, 1], [524, 1], [770, 1]] },
  texts: [
    ['t', '标题（| 分行）', '坚持|是一种|生活态度'],
    ['items', '三条（| 分隔）', '设定目标|克服困难|收获成长'],
    ['hand', '配图手写', '未来可期']
  ],
  rounds: [['roundSub', '配图圆角', 3.6]],
  cells: [bc(222, 0, 278, 520, tall(), 'y', 't'), bc(20, 532, 458, 183, { roundKey: 'roundSub' }, 'x')],
  under: (o, B, g) => {
    lightBg(o, B, [[80, 200, 240, 0.55]], '#F0DCD9', '#F4E2DE')
    slot(o, g, 1, false, 'mountain')
  },
  over: (o, t, g, B) => {
    const ink = pcol(o, 'ink', '字色', '#1F2A4A')
    frames(o, g, B, [1], 3, 'rgba(255,255,255,0.9)', 'rgba(80,40,40,0.18)')
    mod(o, 'title', '标题', () => {
      const ts = HEI(B.k(40), ink, 900, { align: 'left', maxW: B.d(180) })
      listOf(t('t'))
        .slice(0, 3)
        .forEach((s, i) => rise(g, ap(o, 0.05 + i * 0.1, 0.45), B.d(12), () => line(g, s, B.x(35), B.y(140 + i * 48), ts)))
      doodle(g, 'sparkle', B.x(40), B.y(98), B.k(9), ink, ap(o, 0.4, 0.4))
      heartO(g, B.x(199), B.y(176), B.d(10), ink, B.d(2.4), 8, ap(o, 0.45, 0.4))
      swash(g, B.x(56), B.y(274), B.x(196), B.y(263), pcol(o, 'lineCol', '下划线颜色', '#6C8CF0'), ap(o, 0.5, 0.45), B.k(3.4), 0.15)
    })
    mod(o, 'list', '三条', () => {
      const ts = HEI(B.k(25), ink, 700, { align: 'left', maxW: B.d(120) })
      listOf(t('items'))
        .slice(0, ROW15.length)
        .forEach((s, i) => {
          const y = B.y(ROW15[i])
          rise(g, ap(o, 0.35 + i * 0.12, 0.45), B.d(10), () => {
            disc(g, B.x(56), y, B.d(19), 'rgba(255,255,255,0.85)')
            glyph(g, ICO15[i % ICO15.length], B.x(56), y, B.k(13), ink, { lw: B.k(2.6) })
            line(g, s, B.x(92), y + B.d(1), ts)
          })
        })
    })
    mod(o, 'hand', '配图手写', () => {
      const col = pcol(o, 'handCol', '手写颜色', '#FFFFFF')
      tilt(g, B.x(330), B.y(590), -8, () =>
        line(g, t('hand'), 0, 0, HAND(B.k(36), col, { align: 'center', bold: 0.03, shadow: 'rgba(0,0,0,0.35)', maxW: B.d(200) }), ap(o, 0.5, 0.8))
      )
      dPlane(g, B.x(422), B.y(574), B.k(14), col, ap(o, 0.9, 0.4), -5)
      swash(g, B.x(270), B.y(652), B.x(432), B.y(615), col, ap(o, 1.0, 0.45), B.k(3), 0.2)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 16 感谢观看：晚霞底（远山 / 近山剪影 + 松树）+ 圆形人像（手绘双圈 + 两边强调短线）+ 白色手写大字 + 小字 + 四个互动按钮（c16，506 × 770）
// ═══════════════════════════════════════════════════════════════════

/** 晚霞底：天空三段渐变 + 地平线暖光 + 两道山脊剪影（铺满画面宽）+ 右边几棵松树（颜色可调） */
function sunset(o: O, B: BM): void {
  const c = o.c
  const gr = c.createLinearGradient(0, 0, 0, B.y(520))
  gr.addColorStop(0, pcol(o, 'bg1', '天空（上）', '#334070'))
  gr.addColorStop(0.62, pcol(o, 'bg2', '天空（中）', '#6A5379'))
  gr.addColorStop(1, pcol(o, 'bg3', '地平线', '#B9766E'))
  c.fillStyle = gr
  c.fillRect(0, 0, o.w, o.h)
  glow(o, B, 210, 505, 220, '#F0A070', 0.35)
  const near = pcol(o, 'hillCol', '近山颜色', '#141821')
  const ridge = (base: number, amp: number, f: number, ph: number, col: string): void => {
    c.beginPath()
    c.moveTo(0, o.h)
    const n = 32
    for (let i = 0; i <= n; i += 1) {
      const x = (o.w * i) / n
      const u = x / Math.max(1, B.d(506))
      c.lineTo(x, B.y(base) - B.d(amp) * (0.55 + 0.3 * Math.sin(u * f + ph) + 0.15 * Math.sin(u * f * 2.7 + ph * 1.7)))
    }
    c.lineTo(o.w, o.h)
    c.closePath()
    c.fillStyle = col
    c.fill()
  }
  ridge(505, 70, 7, 0.6, 'rgba(74,50,72,0.85)')
  ridge(548, 42, 5, 2.1, near)
  // 右边松树
  const pine = (rx: number, h: number): void => {
    const x = B.x(rx)
    const yb = B.y(546)
    const H = B.d(h)
    c.beginPath()
    for (let j = 0; j < 4; j += 1) {
      const top = yb - H + (H * j) / 4.4
      const half = B.d(8 + j * 5)
      c.moveTo(x, top)
      c.lineTo(x + half, top + H * 0.32)
      c.lineTo(x - half, top + H * 0.32)
      c.closePath()
    }
    c.rect(x - B.d(2), yb - H * 0.2, B.d(4), H * 0.2)
    c.fillStyle = near
    c.fill()
  }
  pine(452, 72)
  pine(474, 98)
  pine(494, 64)
}

const BTN16: Array<[number, 'heart' | 'chat' | 'star' | 'plus']> = [
  [95, 'heart'],
  [205, 'chat'],
  [310, 'star'],
  [415, 'plus']
]

talk({
  id: 'p48-thanks-end',
  name: '结尾·感谢观看·互动按钮',
  board: { W: 506, H: 770, gy: [[0, 1], [290, 1], [530, 1], [770, 1]] },
  texts: [
    ['big', '大字', '感谢观看'],
    ['sub', '小字', '喜欢的话  记得点赞+关注哦'],
    ['btns', '按钮文字（| 分隔）', '点赞|评论|收藏|关注']
  ],
  cells: [bcircle(253, 165, 190, face())],
  under: (o, B) => sunset(o, B),
  over: (o, t, g, B) => {
    const ink = pcol(o, 'ink', '字色', '#FFFFFF')
    const q0 = o.cells[0]
    cellRing(o, g, 0, '#FFFFFF', B.k(4), ap(o, 0, 0.5), 'rgba(0,0,0,0.25)', B.k(10))
    if (q0) sketchRing(g, q0.x + q0.w / 2, q0.y + q0.h / 2, q0.w / 2 + B.d(9), ink, B.d(2), ap(o, 0.1, 0.8))
    mod(o, 'burst', '强调短线', () => {
      const k = ap(o, 0.3, 0.5)
      burst(
        g,
        B.x(150),
        B.y(150),
        [
          [-160, B.d(16), B.d(40)],
          [178, B.d(16), B.d(38)],
          [155, B.d(16), B.d(36)]
        ],
        ink,
        B.d(5),
        k
      )
      burst(
        g,
        B.x(358),
        B.y(130),
        [
          [-28, B.d(16), B.d(42)],
          [-6, B.d(16), B.d(40)],
          [16, B.d(16), B.d(36)]
        ],
        ink,
        B.d(5),
        k
      )
    })
    mod(o, 'big', '大字', () => {
      const k = ap(o, 0.2, 0.8)
      tilt(g, B.x(245), B.y(345), -5, () => line(g, t('big'), 0, 0, HAND(B.k(62), ink, { align: 'center', bold: 0.025, shadow: 'rgba(0,0,0,0.25)', maxW: B.d(360) }), k))
      tilt(g, B.x(245), B.y(425), -7, () => line(g, t('sub'), 0, 0, HAND(B.k(27), ink, { align: 'center', bold: 0.02, maxW: B.d(340) }), clamp(k * 1.5 - 0.4, 0, 1)))
      heartO(g, B.x(426), B.y(376), B.d(13), ink, B.d(2.6), 10, ap(o, 0.9, 0.4))
      swash(g, B.x(240), B.y(457), B.x(302), B.y(447), ink, ap(o, 1.0, 0.4), B.k(2.4), 0.1)
    })
    mod(o, 'btns', '互动按钮', () => {
      const labels = listOf(t('btns'))
      const red = pcol(o, 'redCol', '关注按钮颜色', '#F4505E')
      BTN16.forEach(([x, kind], i) => {
        const cx = B.x(x)
        const cy = B.y(578)
        pop(g, ap(o, 0.5 + i * 0.1, 0.4), cx, cy, () => {
          if (kind === 'plus') {
            disc(g, cx, cy, B.d(25), red)
            glyph(g, 'plus', cx, cy, B.k(13), '#FFFFFF', { lw: B.k(4) })
          } else fillIco(g, kind, cx, cy, B.k(kind === 'star' ? 25 : 23), ink, '#3A3550')
          if (labels[i]) line(g, labels[i], cx, B.y(632), HEI(B.k(21), ink, 700, { align: 'center', maxW: B.d(80) }))
        })
      })
    })
  }
})
